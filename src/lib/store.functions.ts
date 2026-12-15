import { createServerFn } from "@tanstack/react-start";
import { requireAuth } from "@/lib/supabase-auth.middleware";
import { z } from "zod";
import { SUPPLIERS, nextSupplierCode } from "@/lib/clothing";
import { DEFAULT_PACKAGING_COST, normalizePackagingItems } from "@/lib/sales";
import { type CashPlan, normalizePlan } from "@/lib/cash";
import { recalcOrders } from "@/lib/order-recalc";
import { normalizeAdSettings } from "@/lib/ad-text";
import { normalizePlatformFees } from "@/lib/platform-prices";

export interface SupplierRow {
  id: string | null;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  instagram: string | null;
  notes: string | null;
  created_at?: string | null;
}

/** Lê os fornecedores; se a tabela ainda não existir, usa a lista padrão. */
export async function fetchSuppliers(supabase: any): Promise<SupplierRow[]> {
  const { data, error } = await supabase.from("suppliers").select("*").order("code");
  if (error || !data) {
    return SUPPLIERS.map((s) => ({
      id: null,
      code: s.code,
      name: s.value,
      address: null,
      phone: null,
      instagram: null,
      notes: null,
    }));
  }
  return data;
}

/** Lê o custo de embalagem por peça; sem configuração, usa o padrão. */
export async function fetchPackagingCost(supabase: any): Promise<number> {
  const { data, error } = await supabase
    .from("store_settings")
    .select("value")
    .eq("key", "packaging_cost")
    .maybeSingle();
  const n = Number(data?.value);
  return error || !Number.isFinite(n) || n < 0 ? DEFAULT_PACKAGING_COST : n;
}

export const listSuppliers = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => fetchSuppliers(context.supabase));

const supplierSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Nome é obrigatório").max(80),
  address: z
    .string()
    .max(500, "Endereço muito longo (máx. 500 caracteres).")
    .optional()
    .or(z.literal("")),
  phone: z
    .string()
    .max(300, "Contato muito longo (máx. 300 caracteres). Use Observações para detalhes.")
    .optional()
    .or(z.literal("")),
  instagram: z
    .string()
    .max(200, "Instagram/site muito longo (máx. 200 caracteres).")
    .optional()
    .or(z.literal("")),
  notes: z
    .string()
    .max(3000, "Observações muito longas (máx. 3000 caracteres).")
    .optional()
    .or(z.literal("")),
});

export const saveSupplier = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) => supplierSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { id, ...r } = data;
    const row = {
      name: r.name,
      address: r.address || null,
      phone: r.phone || null,
      instagram: r.instagram || null,
      notes: r.notes || null,
    };
    if (id) {
      const { data: before } = await context.supabase
        .from("suppliers")
        .select("name")
        .eq("id", id)
        .single();
      const { data: saved, error } = await context.supabase.from("suppliers").update(row).eq("id", id).select("id");
      if (error) throw new Error(error.message);
      if (saved?.length !== 1) throw new Error("Fornecedor não encontrado ou sem permissão para editar.");
      // Mantém produtos e compras ligados ao fornecedor se o nome mudar.
      if (before && before.name !== row.name) {
        // products.supplier is immutable origin history, not the live supplier link.
        await context.supabase
          .from("purchases")
          .update({ supplier: row.name })
          .eq("supplier", before.name);
      }
      return { ok: true };
    }
    const { data: existing, error: readError } = await context.supabase
      .from("suppliers")
      .select("code");
    if (readError) throw new Error(readError.message);
    const code = nextSupplierCode((existing ?? []).map((s) => s.code));
    const { error } = await context.supabase
      .from("suppliers")
      .insert({ ...row, code, created_by: context.userId });
    if (error)
      throw new Error(
        error.message.includes("duplicate")
          ? "Já existe um fornecedor com esse nome."
          : error.message,
      );
    return { ok: true, code };
  });

export const deleteSupplier = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: sup } = await context.supabase
      .from("suppliers")
      .select("name")
      .eq("id", data.id)
      .single();
    if (sup) {
      const { count } = await context.supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("supplier", sup.name);
      if ((count ?? 0) > 0)
        throw new Error(
          "Este fornecedor tem produtos cadastrados. Altere os produtos antes de excluir.",
        );
    }
    const { error } = await context.supabase.from("suppliers").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getPackagingCost = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => ({ value: await fetchPackagingCost(context.supabase) }));

export const savePackagingCost = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) => z.object({ value: z.coerce.number().min(0).max(1000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("store_settings").upsert({
      key: "packaging_cost",
      value: data.value,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Valores de cada tipo de embalagem (sacolas), marcados na venda. */
export const getPackagingItems = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("store_settings")
      .select("value")
      .eq("key", "packaging_items")
      .maybeSingle();
    return normalizePackagingItems(error ? null : data?.value);
  });

export const savePackagingItems = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) =>
    z
      .array(
        z.object({
          id: z.string().max(60),
          name: z.string().max(120),
          price: z.coerce.number().min(0).max(1000),
        }),
      )
      .max(20)
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("store_settings").upsert({
      key: "packaging_items",
      value: normalizePackagingItems(data).map((i) => ({ ...i })),
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Plano do caixa (aporte inicial e % de cada pote), guardado nas configurações da loja. */
export async function fetchCashPlan(supabase: any): Promise<CashPlan> {
  const { data, error } = await supabase
    .from("store_settings")
    .select("value")
    .eq("key", "cash_plan")
    .maybeSingle();
  return normalizePlan(error ? null : data?.value);
}

export const saveCashPlan = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) =>
    z
      .object({
        initialCapital: z.coerce.number().min(0).max(10_000_000),
        otherPurposesPct: z.coerce.number().min(0).max(100),
        taxPerSale: z.coerce.number().min(0).max(10_000),
        reservePct: z.coerce.number().min(0).max(100),
        growthPct: z.coerce.number().min(0).max(100),
      })
      .refine(
        (p) => p.reservePct + p.growthPct <= 100,
        "Reserva + crescimento não podem passar de 100% do lucro.",
      )
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("store_settings").upsert({
      key: "cash_plan",
      value: data,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    // O % para outros fins e o DAS entram no lucro de toda venda: atualiza as vendas já lançadas.
    await recalcOrders(context.supabase, null, data.otherPurposesPct, data.taxPerSale);
    return { ok: true };
  });

export const getCashPlan = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => fetchCashPlan(context.supabase));

/** Configuração dos anúncios: estações do Metrô usadas em todos os anúncios informais. */
export const getAdSettings = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("store_settings")
      .select("value")
      .eq("key", "ad_settings")
      .maybeSingle();
    return normalizeAdSettings(data?.value);
  });

export const saveAdSettings = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) =>
    z.object({ metroStations: z.string().trim().min(1, "Informe as estações").max(600) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("store_settings").upsert({
      key: "ad_settings",
      value: data,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error("Só administradores e gerentes podem alterar as estações.");
    return { ok: true };
  });

/** Taxas do Mercado Livre usadas na margem por plataforma do produto. */
export const getPlatformFees = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("store_settings")
      .select("value")
      .eq("key", "platform_fees")
      .maybeSingle();
    return normalizePlatformFees(data?.value);
  });

export const savePlatformFees = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) =>
    z
      .object({
        mlClassicoPct: z.coerce.number().min(0).max(100),
        mlPremiumPct: z.coerce.number().min(0).max(100),
        mlFixed: z.coerce.number().min(0).max(1000),
        mlFixedBelow: z.coerce.number().min(0).max(100000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("store_settings").upsert({
      key: "platform_fees",
      value: data,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
