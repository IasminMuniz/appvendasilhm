import { countStock, stockWithBaseline, type StockCount } from "@/lib/stock";

/**
 * Recalcula o estoque pelas entradas e saídas e grava no produto.
 * Só para produtos que têm compra recebida lançada (os demais mantêm o estoque digitado).
 */
export async function recountStock(supabase: any): Promise<Map<string, StockCount>> {
  const [ins, outs] = await Promise.all([
    supabase
      .from("purchase_items")
      .select("product_id, quantity, purchases(status)")
      .not("product_id", "is", null),
    supabase.from("order_items").select("product_id, quantity, orders(status)"),
  ]);
  if (ins.error || outs.error) return new Map();
  const counts = countStock([
    ...(ins.data ?? []).map((r: any) => ({
      product_id: r.product_id,
      quantity: r.quantity,
      status: r.purchases?.status,
      kind: "in" as const,
    })),
    ...(outs.data ?? []).map((r: any) => ({
      product_id: r.product_id,
      quantity: r.quantity,
      status: r.orders?.status,
      kind: "out" as const,
    })),
  ]);
  const withPurchase = [...counts.entries()].filter(([, c]) => c.entradas > 0);
  const { data: prods } = await supabase
    .from("products")
    .select("id, stock, stock_baseline")
    .in(
      "id",
      withPurchase.map(([id]) => id),
    );
  for (const p of prods ?? []) {
    const c = counts.get(p.id);
    if (!c) continue;
    if (p.stock_baseline != null) c.estoque = stockWithBaseline(Number(p.stock_baseline), c.entradas, c.saidas);
    if (Number(p.stock ?? 0) !== c.estoque) {
      await supabase.from("products").update({ stock: c.estoque }).eq("id", p.id);
    }
  }
  // Previously received purchases may have been removed/cancelled. Their preserved
  // baseline must still be used, even when there are no remaining incoming pieces.
  const { data: based } = await supabase.from("products").select("id, stock, stock_baseline").not("stock_baseline", "is", null);
  for (const p of based ?? []) {
    const c = counts.get(p.id) ?? { entradas: 0, saidas: 0, estoque: 0 };
    c.estoque = stockWithBaseline(Number(p.stock_baseline), c.entradas, c.saidas);
    counts.set(p.id, c);
    if (Number(p.stock) !== c.estoque) {
      const { error } = await supabase.from("products").update({ stock: c.estoque }).eq("id", p.id);
      if (error) throw new Error(error.message);
    }
  }
  return counts;
}

/** Capture the pre-purchase balance before the first new received purchase is inserted. */
export async function initializeStockBaselines(supabase: any, ids: string[]) {
  if (!ids.length) return;
  const { data: products, error } = await supabase.from("products").select("id, stock, stock_baseline").in("id", [...new Set(ids)]);
  if (error) throw new Error(error.message);
  for (const p of products ?? []) {
    if (p.stock_baseline != null) continue;
    const [incoming, outgoing] = await Promise.all([
      supabase.from("purchase_items").select("quantity, purchases(status)").eq("product_id", p.id),
      supabase.from("order_items").select("quantity, orders(status)").eq("product_id", p.id),
    ]);
    if (incoming.error || outgoing.error) throw new Error("Não foi possível conferir o estoque antes da compra.");
    const ins = (incoming.data ?? []).filter((i: any) => i.purchases?.status === "Recebido").reduce((s: number, i: any) => s + Number(i.quantity), 0);
    const outs = (outgoing.data ?? []).filter((i: any) => i.orders?.status !== "cancelado").reduce((s: number, i: any) => s + Number(i.quantity), 0);
    const result = await supabase.from("products").update({ stock_baseline: Number(p.stock) - ins + outs }).eq("id", p.id).is("stock_baseline", null).select("id");
    if (result.error || !result.data?.length) throw new Error("Não foi possível preservar o saldo de estoque.");
  }
}
