import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuth } from "@/lib/supabase-auth.middleware";
import type { Tables } from "@/integrations/supabase/types";
import { PRODUCT_TYPES, buildSku, calcMargin, isShoe, normalizeStyle, productStyles } from "@/lib/clothing";
import { type SupplierCost, isLegacySku, supplierCosts } from "@/lib/catalog";
import {
  type ModelLike,
  assignModelNumber,
  createVariations,
  receivedCostLines,
} from "@/lib/catalog.server";
import { recountStock } from "@/lib/stock.server";
import { recalcSalesForProducts } from "@/lib/order-recalc";

export type ModelRow = Tables<"product_models">;
export type VariationRow = Tables<"products">;
export interface ModelWithVariations extends ModelRow {
  variations: VariationRow[];
  /** Fornecedores das compras e de origem, para a pesquisa. */
  suppliers: string[];
  /** Produto antigo ainda sem modelo: abre direto na variação. */
  orphan: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ctx = { supabase: any; userId: string };

async function assertAdmin(context: Ctx) {
  const { data: roles } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId);
  if (!roles?.some((r: { role: string }) => r.role === "admin"))
    throw new Error("Apenas administradores podem gerenciar produtos.");
}

const text = (max: number) => z.string().max(max).optional().or(z.literal(""));

const modelSchema = z.object({
  name: z.string().trim().min(1, "Nome é obrigatório").max(200),
  model_code: text(20),
  product_type: z.enum(PRODUCT_TYPES, { message: "Escolha o tipo de produto" }),
  material: text(40),
  style: text(80),
  style_extras: z.array(z.string().max(80)).max(12).default([]),
  pattern: text(80),
  description: text(2000),
  active: z.boolean().default(true),
});

const platformPricesSchema = z
  .array(
    z.object({
      platform: z.string().trim().min(1).max(40),
      price: z.coerce.number().min(0),
      fee: z.coerce.number().min(0).nullable().default(null),
      ads: z.coerce.number().min(0).default(0),
      freight: z.coerce.number().min(0).default(0),
      other: z.coerce.number().min(0).default(0),
      otherDescription: z.string().trim().max(300).default(""),
    }),
  )
  .max(10)
  .default([]);

const batchSchema = z.object({
  color: z.string().min(1, "Escolha a cor").max(80),
  sizes: z
    .array(z.object({ size: z.string().min(1).max(20), quantity: z.coerce.number().int().min(0).max(9999) }))
    .min(1, "Marque pelo menos um tamanho"),
  price: z.coerce.number().min(0).default(0),
  platform_prices: platformPricesSchema,
  cost: z.coerce.number().min(0).default(0),
  condition: z.enum(["novo", "seminovo"]).default("novo"),
  condition_notes: text(300),
});

function modelFields(d: z.infer<typeof modelSchema>) {
  const styles = productStyles(d);
  const style = isShoe(d.product_type) ? (styles[0] ?? "") : normalizeStyle(d.style);
  return {
    name: d.name,
    model_code: d.model_code?.trim().toUpperCase() || null,
    product_type: d.product_type,
    material: d.material || null,
    style: style || null,
    style_extras: styles.slice(1),
    pattern: d.pattern || null,
    description: d.description || null,
    active: d.active,
  };
}

async function signed(supabase: Ctx["supabase"], url: string) {
  if (url.startsWith("http")) return url;
  const { data } = await supabase.storage.from("product-assets").createSignedUrl(url, 60 * 60);
  return data?.signedUrl ?? url;
}

/** Uma linha por modelo, com as variações e o estoque já conferido. */
export const listModels = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }): Promise<ModelWithVariations[]> => {
    await recountStock(context.supabase);
    const [models, products, buys] = await Promise.all([
      context.supabase.from("product_models").select("*").order("name"),
      context.supabase.from("products").select("*").order("color").order("size"),
      context.supabase.from("purchase_items").select("product_id, purchases(supplier)").not("product_id", "is", null),
    ]);
    if (models.error) throw new Error(models.error.message);
    if (products.error) throw new Error(products.error.message);
    const bought = new Map<string, string[]>();
    for (const b of (buys.data ?? []) as { product_id: string; purchases: { supplier: string | null } | null }[]) {
      if (b.purchases?.supplier) bought.set(b.product_id, [...(bought.get(b.product_id) ?? []), b.purchases.supplier]);
    }
    const all = (products.data ?? []) as VariationRow[];
    const suppliersOf = (vs: VariationRow[]) => [
      ...new Set(vs.flatMap((v) => [v.supplier, ...(bought.get(v.id) ?? [])]).filter(Boolean) as string[]),
    ];
    const grouped: ModelWithVariations[] = ((models.data ?? []) as ModelRow[]).map((m) => {
      const variations = all.filter((v) => v.model_id === m.id);
      return { ...m, variations, suppliers: suppliersOf(variations), orphan: false };
    });
    const orphans: ModelWithVariations[] = all
      .filter((v) => !v.model_id)
      .map((v) => ({
        id: v.id,
        name: v.name,
        model_code: null,
        model_number: v.model_number,
        product_type: v.product_type,
        style: v.style,
        style_extras: v.style_extras,
        pattern: v.pattern,
        material: v.material,
        description: v.description,
        active: v.active,
        created_at: v.created_at,
        updated_at: v.updated_at,
        variations: [v],
        suppliers: suppliersOf([v]),
        orphan: true,
      }));
    return [...grouped, ...orphans].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  });

export interface ModelImage {
  id: string;
  product_id: string;
  url: string;
  signedUrl: string;
  caption: string | null;
}

export interface ModelDetail {
  model: ModelRow;
  variations: VariationRow[];
  images: ModelImage[];
  /** Custo por fornecedor nas compras recebidas do modelo, do mais barato para o mais caro. */
  costs: SupplierCost[];
  /** Fornecedor salvo no cadastro antigo das variações (peças sem compra lançada). */
  origins: { supplier: string; quantity: number; cost: number }[];
  /** Variações cujo estoque e custo vêm das compras recebidas. */
  purchased: string[];
}

export const getModel = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<ModelDetail> => {
    await recountStock(context.supabase);
    const [model, products] = await Promise.all([
      context.supabase.from("product_models").select("*").eq("id", data.id).maybeSingle(),
      context.supabase.from("products").select("*").eq("model_id", data.id).order("color").order("size"),
    ]);
    if (model.error) throw new Error(model.error.message);
    if (!model.data) throw new Error("Modelo não encontrado.");
    const variations = (products.data ?? []) as VariationRow[];
    const ids = variations.map((v) => v.id);
    const [imgs, lines] = await Promise.all([
      ids.length
        ? context.supabase
            .from("product_images")
            .select("id, product_id, url, caption, position, created_at")
            .in("product_id", ids)
            .order("position")
            .order("created_at")
        : Promise.resolve({ data: [] }),
      receivedCostLines(context.supabase, ids),
    ]);
    const images: ModelImage[] = await Promise.all(
      ((imgs.data ?? []) as { id: string; product_id: string; url: string; caption: string | null }[]).map(
        async (i) => ({ id: i.id, product_id: i.product_id, url: i.url, caption: i.caption, signedUrl: await signed(context.supabase, i.url) }),
      ),
    );
    const purchased = [...new Set(lines.map((l) => l.product_id))];
    const originMap = new Map<string, { supplier: string; quantity: number; cost: number }>();
    for (const v of variations) {
      if (!v.supplier || purchased.includes(v.id)) continue;
      const o = originMap.get(v.supplier) ?? { supplier: v.supplier, quantity: 0, cost: Number(v.cost ?? 0) };
      o.quantity += 1;
      o.cost = Math.min(o.cost, Number(v.cost ?? 0));
      originMap.set(v.supplier, o);
    }
    return {
      model: model.data as ModelRow,
      variations,
      images,
      costs: supplierCosts(lines),
      origins: [...originMap.values()],
      purchased,
    };
  });

/** Cria o modelo e, de uma vez, as variações da primeira cor (uma por tamanho marcado). */
export const createModel = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) => z.object({ model: modelSchema, batch: batchSchema }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: created, error } = await context.supabase
      .from("product_models")
      .insert(modelFields(data.model))
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    try {
      await createVariations(context.supabase, created as ModelLike, data.batch);
    } catch (e) {
      await context.supabase.from("product_models").delete().eq("id", created.id);
      throw e;
    }
    return { id: created.id as string };
  });

/** Adiciona outra cor (ou mais tamanhos) a um modelo que já existe. */
export const addModelVariations = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) => z.object({ model_id: z.string().uuid(), batch: batchSchema }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: model, error } = await context.supabase
      .from("product_models")
      .select("*")
      .eq("id", data.model_id)
      .single();
    if (error) throw new Error(error.message);
    const ids = await createVariations(context.supabase, model as ModelLike, data.batch);
    return { created: ids.length };
  });

/** Atualiza o modelo e espelha tipo, material, estilo e padrão nas variações (os SKUs não mudam). */
export const updateModel = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) => modelSchema.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { id, ...rest } = data;
    const fields = modelFields(rest);
    const { error } = await context.supabase.from("product_models").update(fields).eq("id", id);
    if (error) throw new Error(error.message);
    const { error: mirrorError } = await context.supabase
      .from("products")
      .update({
        product_type: fields.product_type,
        material: fields.material,
        style: fields.style,
        style_extras: fields.style_extras,
        pattern: fields.pattern,
      })
      .eq("model_id", id);
    if (mirrorError) throw new Error(mirrorError.message);
    return { ok: true };
  });

const variationSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1, "Nome é obrigatório").max(200),
  color: text(80),
  size: text(20),
  price: z.coerce.number().min(0, "Preço deve ser maior ou igual a zero"),
  platform_prices: platformPricesSchema,
  cost: z.coerce.number().min(0).default(0),
  stock: z.coerce.number().int().min(0).default(0),
  condition: z.enum(["novo", "seminovo"]).default("novo"),
  condition_notes: text(300),
  description: text(2000),
  active: z.boolean().default(true),
});

/**
 * Atualiza uma variação. SKU antigo (com fornecedor) nunca muda; com compra recebida,
 * estoque e custo vêm das compras e não são editados aqui.
 */
export const updateVariation = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) => variationSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { data: current, error: readError } = await context.supabase
      .from("products")
      .select("*")
      .eq("id", data.id)
      .single();
    if (readError) throw new Error(readError.message);
    const hasPurchases = (await receivedCostLines(context.supabase, [data.id])).length > 0;
    const cost = hasPurchases ? Number(current.cost ?? 0) : data.cost;

    let sku: string | null = current.sku;
    if (!isLegacySku(sku) && current.model_id) {
      const { data: model } = await context.supabase
        .from("product_models")
        .select("*")
        .eq("id", current.model_id)
        .single();
      if (model) {
        const number = await assignModelNumber(context.supabase, model as ModelLike);
        const next = buildSku({ style: model.style, color: data.color, pattern: model.pattern, model_number: number, size: data.size });
        if (next && next !== sku) {
          const { data: clash } = await context.supabase.from("products").select("id").eq("sku", next).neq("id", data.id);
          if (clash?.length) throw new Error(`O SKU ${next} já existe em outro produto.`);
        }
        sku = next ?? sku;
      }
    }

    const { error } = await context.supabase
      .from("products")
      .update({
        name: data.name,
        color: data.color || null,
        size: data.size || null,
        price: data.price,
        platform_prices: data.platform_prices,
        cost,
        margin_percent: calcMargin(data.price, cost),
        ...(hasPurchases ? {} : { stock: data.stock, ...(current.stock_baseline != null ? { stock_baseline: current.stock_baseline + data.stock - current.stock } : {}) }),
        condition: data.condition,
        condition_notes: data.condition === "seminovo" ? data.condition_notes || null : null,
        description: data.description || null,
        active: data.active,
        sku,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);

    if (cost !== Number(current.cost ?? 0)) await recalcSalesForProducts(context.supabase, [data.id]);
    if (Number(current.price) !== Number(data.price)) {
      await context.supabase.from("product_price_history").insert({
        product_id: data.id,
        old_price: Number(current.price),
        new_price: Number(data.price),
        changed_by: context.userId,
      });
    }
    return { ok: true };
  });

/** Exclui modelos com todas as variações. Modelo com venda, compra ou orçamento ligado não é excluído. */
export const deleteModels = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d: { ids: string[] }) =>
    z.object({ ids: z.array(z.string().uuid()).min(1, "Selecione ao menos um registro").max(200) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    let deleted = 0;
    for (const id of data.ids) {
      const { data: vars } = await context.supabase.from("products").select("id").eq("model_id", id);
      const ids = ((vars ?? []) as { id: string }[]).map((v) => v.id);
      if (ids.length) {
        const [sales, quotes] = await Promise.all([
          context.supabase.from("order_items").select("id", { count: "exact", head: true }).in("product_id", ids),
          context.supabase.from("quote_items").select("id", { count: "exact", head: true }).in("product_id", ids),
        ]);
        if ((sales.count ?? 0) > 0 || (quotes.count ?? 0) > 0) continue;
        await context.supabase.from("product_images").delete().in("product_id", ids);
        await context.supabase.from("product_documents").delete().in("product_id", ids);
        const { error } = await context.supabase.from("products").delete().in("id", ids);
        if (error) continue;
      }
      const { data: gone } = await context.supabase.from("product_models").delete().eq("id", id).select("id");
      if (gone?.length) deleted++;
    }
    return { deleted, skipped: data.ids.length - deleted };
  });
