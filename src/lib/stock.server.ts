import { countStock, type StockCount } from "@/lib/stock";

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
  if (!withPurchase.length) return counts;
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
    if (p.stock_baseline != null) c.estoque = Math.max(0, Number(p.stock_baseline) + c.entradas - c.saidas);
    if (Number(p.stock ?? 0) !== c.estoque) {
      await supabase.from("products").update({ stock: c.estoque }).eq("id", p.id);
    }
  }
  // Previously received purchases may have been removed/cancelled. Their preserved
  // baseline must still be used, even when there are no remaining incoming pieces.
  const { data: based } = await supabase.from("products").select("id, stock, stock_baseline").not("stock_baseline", "is", null);
  for (const p of based ?? []) {
    const c = counts.get(p.id) ?? { entradas: 0, saidas: 0, estoque: 0 };
    c.estoque = Math.max(0, Number(p.stock_baseline) + c.entradas - c.saidas);
    counts.set(p.id, c);
    if (Number(p.stock) !== c.estoque) {
      const { error } = await supabase.from("products").update({ stock: c.estoque }).eq("id", p.id);
      if (error) throw new Error(error.message);
    }
  }
  return counts;
}
