import { describe, expect, it } from "vitest";

// Run only with an explicitly supplied temporary test session. Never use the
// owner's records: every case creates its own fixtures and cleans their ids.
const url = process.env["RECORD_EDIT_TEST_URL"];
const key = process.env["RECORD_EDIT_TEST_KEY"];
const token = process.env["RECORD_EDIT_TEST_TOKEN"];
const userId = process.env["RECORD_EDIT_TEST_USER"];
const enabled = !!url && !!key && !!token && !!userId;

type Row = Record<string, unknown> & { id: string };
async function request(method: string, path: string, data?: unknown) {
  if (!url || !key || !token) throw new Error("Explicit test credentials required");
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method, headers: { apikey: key, Authorization: `Bearer ${token}`, Prefer: "return=representation", "Content-Type": "application/json" },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  const text = await response.text();
  return { ok: response.ok, data: text ? JSON.parse(text) as unknown : null };
}
async function rows(method: string, path: string, data?: unknown): Promise<Row[]> {
  const r = await request(method, path, data);
  if (!r.ok) throw new Error(`Test database request failed: ${path.split("?")[0]}`);
  return Array.isArray(r.data) ? r.data as Row[] : [];
}
async function first(method: string, path: string, data?: unknown): Promise<Row> {
  const row = (await rows(method, path, data))[0];
  if (!row) throw new Error("Missing test fixture");
  return row;
}
async function fixture() {
  const customer = await first("POST", "customers", { name: "Teste transacional", seller_id: userId });
  const product = await first("POST", "products", { name: "Teste transacional", price: 100, cost: 50, stock: 9, stock_baseline: 8 });
  const sale = await first("POST", "orders", { customer_id: customer.id, seller_id: userId, total: 100, status: "reservado", stock_deducted: true, product_cost: 50 });
  const item = await first("POST", "order_items", { order_id: sale.id, product_id: product.id, quantity: 1, unit_price: 100, total: 100 });
  const payments = await rows("POST", "order_payments", [
    { order_id: sale.id, number: 1, due_date: "2026-12-08", amount: 50, status: "Pago", paid_at: "2026-12-08", created_by: userId },
    { order_id: sale.id, number: 2, due_date: "2027-01-08", amount: 50, status: "Pendente", paid_at: null, created_by: userId },
  ]);
  const purchase = await first("POST", "purchases", { purchase_date: "2026-12-08", description: "Teste transacional", amount: 100, status: "Recebido", stock_added: true, created_by: userId });
  const purchaseItem = await first("POST", "purchase_items", { purchase_id: purchase.id, product_id: product.id, description: "Teste transacional", quantity: 2, amount: 100 });
  return { customer, product, sale, item, payments, purchase, purchaseItem, async cleanup() {
    await rows("DELETE", `order_payments?order_id=eq.${sale.id}`);
    await rows("DELETE", `order_items?order_id=eq.${sale.id}`);
    await rows("DELETE", `orders?id=eq.${sale.id}`);
    await rows("DELETE", `purchase_items?purchase_id=eq.${purchase.id}`);
    await rows("DELETE", `purchases?id=eq.${purchase.id}`);
    await rows("DELETE", `products?id=eq.${product.id}`);
    await rows("DELETE", `customers?id=eq.${customer.id}`);
  } };
}

describe.skipIf(!enabled)("edições reais em conta temporária", () => {
  it("falha depois do ajuste de estoque desfaz tudo, inclusive itens e parcelas", async () => {
    const f = await fixture();
    try {
      const result = await request("POST", "rpc/edit_sale_atomic", {
        _id: f.sale.id, _expected: f.sale["updated_at"],
        _cols: { customer_id: "00000000-0000-4000-8000-000000000099", total: 180, discount_amount: 0, product_cost: 100, channel_fee: 0, profit: 62, margin_percent: 34.44 },
        _items: [{ id: f.item.id, product_id: f.product.id, quantity: 2, unit_price: 90 }],
      });
      expect(result.ok).toBe(false);
      expect(await first("GET", `products?id=eq.${f.product.id}`)).toEqual(f.product);
      expect(await first("GET", `orders?id=eq.${f.sale.id}`)).toEqual(f.sale);
      expect(await first("GET", `order_items?id=eq.${f.item.id}`)).toEqual(f.item);
      expect(await rows("GET", `order_payments?order_id=eq.${f.sale.id}&order=number`)).toEqual(f.payments);
    } finally { await f.cleanup(); }
  }, 30000);
  it("compra editada preserva cadastro e custo sem juros, aplicando só a diferença de peças", async () => {
    const f = await fixture();
    try {
      const result = await request("POST", "rpc/edit_purchase_atomic", {
        _id: f.purchase.id, _expected: f.purchase["updated_at"],
        _row: { purchase_date: "2026-12-08", description: "Teste transacional editado", status: "Recebido", freight: 0, amount_to_pay: 198 },
        _items: [{ id: f.purchaseItem.id, product_id: f.product.id, description: "Teste transacional", quantity: 3, amount: 180 }],
      });
      expect(result.ok).toBe(true);
      const purchase = await first("GET", `purchases?id=eq.${f.purchase.id}`);
      expect(purchase["created_at"]).toBe(f.purchase["created_at"]);
      expect(purchase["amount"]).toBe(180); expect(purchase["amount_to_pay"]).toBe(198);
      const item = await first("GET", `purchase_items?id=eq.${f.purchaseItem.id}`);
      expect(item["created_at"]).toBe(f.purchaseItem["created_at"]); expect(item["quantity"]).toBe(3);
      const product = await first("GET", `products?id=eq.${f.product.id}`);
      expect(product["stock"]).toBe(10); expect(product["cost"]).toBe(60);
      expect((await request("POST", "rpc/reconcile_record_stock", { _ids: [f.product.id] })).ok).toBe(true);
      expect((await first("GET", `products?id=eq.${f.product.id}`))["stock"]).toBe(10);
    } finally { await f.cleanup(); }
  }, 30000);
  it("alterar o cadastro do produto atualiza o texto do item e o resumo da compra", async () => {
    const f = await fixture();
    try {
      await rows("PATCH", `products?id=eq.${f.product.id}`, { name: "Teste renomeado", color: "Rosa", size: "G" });
      expect((await first("GET", `purchase_items?id=eq.${f.purchaseItem.id}`))["description"]).toBe("Teste renomeado · Rosa · Tam. G");
      expect((await first("GET", `purchases?id=eq.${f.purchase.id}`))["description"]).toBe("2× Teste renomeado · Rosa · Tam. G");
    } finally { await f.cleanup(); }
  }, 30000);
});