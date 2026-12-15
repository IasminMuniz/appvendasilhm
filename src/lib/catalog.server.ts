import type { PlatformPrice } from "@/lib/platform-prices";
import { buildSku, calcMargin, nextModelNumber } from "@/lib/clothing";
import { type SupplierPurchase, variationName, weightedAverageCost } from "@/lib/catalog";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sb = any;

export interface ModelLike {
  id: string;
  name: string;
  product_type: string;
  style: string | null;
  style_extras: string[] | null;
  pattern: string | null;
  material: string | null;
  description: string | null;
  model_number: number | null;
}

export interface VariationBatch {
  color: string;
  sizes: { size: string; quantity: number }[];
  price: number;
  /** Preços por plataforma; o primeiro é o principal (igual a `price`). */
  platform_prices?: PlatformPrice[];
  cost: number;
  condition: "novo" | "seminovo";
  condition_notes?: string | null;
}

/**
 * Modelo nº do SKU novo (sem fornecedor): próximo livre entre modelos e produtos
 * com o mesmo estilo e padrão. Único ponto que atribui esse número (Produtos e Compras).
 */
export async function assignModelNumber(supabase: Sb, model: ModelLike): Promise<number | null> {
  if (model.model_number != null) return model.model_number;
  if (!model.style || !model.pattern) return null;
  const [models, products] = await Promise.all([
    supabase.from("product_models").select("model_number").eq("style", model.style).eq("pattern", model.pattern),
    supabase.from("products").select("model_number").eq("style", model.style).eq("pattern", model.pattern),
  ]);
  const used = [...(models.data ?? []), ...(products.data ?? [])].map(
    (r: { model_number: number | null }) => r.model_number,
  );
  const next = nextModelNumber(used);
  const { error } = await supabase.from("product_models").update({ model_number: next }).eq("id", model.id);
  if (error) throw new Error(error.message);
  model.model_number = next;
  return next;
}

/** Cria as variações (uma por tamanho) de uma cor do modelo e devolve os ids, na ordem dos tamanhos. */
export async function createVariations(supabase: Sb, model: ModelLike, batch: VariationBatch): Promise<string[]> {
  if (!batch.sizes.length) throw new Error("Marque pelo menos um tamanho.");
  const { data: existing } = await supabase
    .from("products")
    .select("color, size")
    .eq("model_id", model.id);
  const taken = new Set((existing ?? []).map((v: { color: string | null; size: string | null }) => `${v.color}|${v.size}`));
  const dup = batch.sizes.find((s) => taken.has(`${batch.color}|${s.size}`));
  if (dup) throw new Error(`Este modelo já tem a variação ${batch.color} ${dup.size}.`);

  const number = await assignModelNumber(supabase, model);
  const rows = batch.sizes.map((s) => ({
    model_id: model.id,
    name: variationName(model.name, batch.color),
    description: model.description,
    product_type: model.product_type,
    material: model.material,
    style: model.style,
    style_extras: model.style_extras ?? [],
    pattern: model.pattern,
    color: batch.color,
    size: s.size,
    model_number: number,
    sku: buildSku({ style: model.style, color: batch.color, pattern: model.pattern, model_number: number, size: s.size }),
    cost: batch.cost,
    price: batch.price,
    platform_prices: batch.platform_prices ?? [],
    margin_percent: calcMargin(batch.price, batch.cost),
    stock: s.quantity,
    active: true,
    condition: batch.condition,
    condition_notes: batch.condition === "seminovo" ? batch.condition_notes || null : null,
  }));
  const skus = rows.map((r) => r.sku).filter(Boolean);
  if (skus.length) {
    const { data: clash } = await supabase.from("products").select("sku").in("sku", skus);
    if (clash?.length) throw new Error(`O SKU ${clash[0].sku} já existe em outro produto.`);
  }
  const { data, error } = await supabase.from("products").insert(rows).select("id, size");
  if (error) throw new Error(error.message);
  const bySize = new Map((data ?? []).map((r: { id: string; size: string }) => [r.size, r.id]));
  return batch.sizes.map((s) => bySize.get(s.size) as string);
}

export interface ReceivedLine extends SupplierPurchase {
  product_id: string;
}

/** Linhas de compras recebidas destes produtos; o total já inclui a parte proporcional do frete. */
export async function receivedCostLines(supabase: Sb, productIds: string[]): Promise<ReceivedLine[]> {
  const ids = [...new Set(productIds.filter(Boolean))];
  if (!ids.length) return [];
  const { data: items, error } = await supabase
    .from("purchase_items")
    .select("product_id, quantity, amount, purchase_id, purchases(supplier, purchase_date, status, freight)")
    .in("product_id", ids);
  if (error) throw new Error(error.message);
  const received = (items ?? []).filter((i: Sb) => i.purchases?.status === "Recebido" && Number(i.quantity) > 0);
  if (!received.length) return [];
  const purchaseIds = [...new Set(received.map((i: Sb) => i.purchase_id))];
  const { data: all } = await supabase.from("purchase_items").select("purchase_id, amount").in("purchase_id", purchaseIds);
  const totals = new Map<string, number>();
  for (const r of all ?? []) totals.set(r.purchase_id, (totals.get(r.purchase_id) ?? 0) + Number(r.amount));
  return received.map((i: Sb) => {
    const total = totals.get(i.purchase_id) ?? 0;
    const freight = Number(i.purchases?.freight ?? 0);
    const share = total > 0 ? (Number(i.amount) / total) * freight : 0;
    return {
      product_id: i.product_id,
      supplier: i.purchases?.supplier ?? null,
      date: i.purchases?.purchase_date ?? "",
      quantity: Number(i.quantity),
      total: Number(i.amount) + share,
    };
  });
}

/**
 * Grava em cada variação o custo médio ponderado das compras recebidas dela.
 * Variação sem compra recebida mantém o custo salvo.
 */
export async function refreshAverageCost(supabase: Sb, productIds: string[]): Promise<void> {
  const ids = [...new Set(productIds.filter(Boolean))];
  if (!ids.length) return;
  const lines = await receivedCostLines(supabase, ids);
  const { data: prods } = await supabase.from("products").select("id, price, cost").in("id", ids);
  for (const p of prods ?? []) {
    const avg = weightedAverageCost(lines.filter((l) => l.product_id === p.id));
    if (avg == null || avg === Number(p.cost ?? 0)) continue;
    await supabase
      .from("products")
      .update({ cost: avg, margin_percent: calcMargin(Number(p.price ?? 0), avg) })
      .eq("id", p.id);
  }
}
