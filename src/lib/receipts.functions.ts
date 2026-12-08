import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireAuth } from "@/lib/supabase-auth.middleware";
import {
  type ReceiptData,
  type ReceiptPayment,
  conditionLabel,
  normalizeReceiptSettings,
  receiptCode,
  frozenReceipt,
} from "@/lib/receipt";
import { DEFAULT_PRODUCT_TYPE } from "@/lib/clothing";
import { saleCode } from "@/lib/sales";

const KEY = "receipt_settings";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function readSettings(supabase: any) {
  const { data } = await supabase.from("store_settings").select("value").eq("key", KEY).maybeSingle();
  return normalizeReceiptSettings(data?.value);
}

/** Parcelas atuais da venda: o recibo acompanha mudanças de data e recebimento. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadPayments(supabase: any, orderId: string | null): Promise<ReceiptPayment[]> {
  if (!orderId) return [];
  const { data } = await supabase
    .from("order_payments")
    .select("number, amount, due_date, status, paid_at")
    .eq("order_id", orderId)
    .order("number");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (data ?? []).map((p: any) => ({
    number: Number(p.number ?? 0),
    amount: Number(p.amount ?? 0),
    dueDate: p.due_date ?? "",
    paidAt: p.status === "Pago" ? (p.paid_at ?? p.due_date ?? "") : "",
  }));
}

/** Monta o recibo com os dados atuais da venda. Não lê custo, margem nem lucro. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadReceipt(supabase: any, receiptId: string): Promise<ReceiptData> {
  const { data: r, error } = await supabase
    .from("sale_receipts")
    .select("*")
    .eq("id", receiptId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!r) throw new Error("Recibo não encontrado.");

  const base: ReceiptData = {
    id: r.id,
    number: r.receipt_number,
    issuedAt: r.issued_at,
    saleDate: r.sale_date,
    orderId: r.order_id,
    saleCode: "",
    status: "",
    customer: { name: r.customer_name ?? "", phone: "", cpf: "" },
    items: [],
    discount: 0,
    total: Number(r.total ?? 0),
    paymentMethod: "",
    payments: await loadPayments(supabase, r.order_id),
    deliveryMethod: "",
    deliveryPlace: "",
    deliveryDate: "",
  };
  if (r.snapshot) {
    const { data: live } = r.order_id ? await supabase.from("orders").select("status").eq("id", r.order_id).maybeSingle() : { data: null };
    return frozenReceipt(base, r.snapshot, live?.status ?? "");
  }
  if (!r.order_id) return base;

  const { data: o } = await supabase
    .from("orders")
    .select(
      "id, status, total, discount_amount, created_at, order_number, payment_method, delivery_method, delivery_place, delivery_date, customers(name, phone, document), order_items(quantity, total, created_at, products(name, product_type, size, condition))",
    )
    .eq("id", r.order_id)
    .maybeSingle();
  if (!o) return base;

  const doc = String(o.customers?.document ?? "").replace(/\D/g, "");
  return {
    ...base,
    saleDate: o.created_at,
    saleCode: o.order_number ? saleCode(o.order_number) : "",
    status: o.status,
    customer: {
      name: o.customers?.name ?? base.customer.name,
      phone: o.customers?.phone ?? "",
      // Só CPF (11 dígitos) aparece no recibo.
      cpf: doc.length === 11 ? o.customers.document : "",
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    items: (o.order_items ?? []).map((i: any) => ({
      name: i.products?.name ?? "Produto",
      type: i.products?.product_type ?? DEFAULT_PRODUCT_TYPE,
      size: i.products?.size ?? "",
      condition: conditionLabel(i.products?.condition),
      quantity: Number(i.quantity ?? 0),
      total: Number(i.total ?? 0),
    })),
    discount: Number(o.discount_amount ?? 0),
    total: Number(o.total ?? 0),
    paymentMethod: o.payment_method ?? "",
    deliveryMethod: o.delivery_method ?? "",
    deliveryPlace: o.delivery_place ?? "",
    deliveryDate: o.delivery_date ?? "",
  };
}

/** Emite o recibo da venda; se já existir, devolve o mesmo (o número nunca muda). */
export const issueReceipt = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) => z.object({ orderId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase.rpc("issue_receipt", {
      _order_id: data.orderId,
    });
    if (error) throw new Error(error.message);
    return { id: row.id, number: row.receipt_number };
  });

export const getReceipt = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const receipt = await loadReceipt(context.supabase, data.id);
    return { receipt, settings: receipt.issuedSettings ?? await readSettings(context.supabase) };
  });

/** PDF do recibo em base64 (o navegador transforma em arquivo para baixar). */
export const getReceiptPdf = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const receipt = await loadReceipt(context.supabase, data.id);
    // Carregado só aqui: um problema no PDF não pode derrubar a lista nem a emissão.
    const { buildReceiptPdf } = await import("@/lib/receipt-pdf.server");
    const bytes = await buildReceiptPdf(receipt, receipt.issuedSettings ?? await readSettings(context.supabase));
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { base64: btoa(binary), fileName: `recibo-${receiptCode(receipt.number)}.pdf` };
  });

/** Histórico dos recibos emitidos (mais recentes primeiro). */
export const listReceipts = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("sale_receipts")
      .select("*, orders(status, total, order_number, payment_method, customers(name, phone))")
      .order("receipt_number", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => {
      const snapshot = r.snapshot && typeof r.snapshot === "object" && !Array.isArray(r.snapshot) ? r.snapshot : null;
      const customer = snapshot?.["customer"];
      const name = customer && typeof customer === "object" && !Array.isArray(customer) ? customer["name"] : null;
      const phone = customer && typeof customer === "object" && !Array.isArray(customer) ? customer["phone"] : null;
      return ({
      id: r.id,
      number: r.receipt_number,
      code: receiptCode(r.receipt_number),
      issuedAt: r.issued_at,
      saleDate: r.sale_date,
      orderId: r.order_id,
      saleCode: r.orders?.order_number ? saleCode(r.orders.order_number) : "",
      customerName: typeof name === "string" ? name : r.customer_name,
      customerPhone: typeof phone === "string" ? phone : r.orders?.customers?.phone ?? "",
      total: Number(snapshot?.["total"] ?? r.total ?? 0),
      paymentMethod: typeof snapshot?.["paymentMethod"] === "string" ? snapshot["paymentMethod"] : r.orders?.payment_method ?? "",
      cancelled: r.orders?.status === "cancelado",
      saleRemoved: !r.order_id,
    }); });
  });

export const getReceiptSettings = createServerFn({ method: "GET" })
  .middleware([requireAuth])
  .handler(async ({ context }) => readSettings(context.supabase));

export const saveReceiptSettings = createServerFn({ method: "POST" })
  .middleware([requireAuth])
  .inputValidator((d) =>
    z
      .object({
        storeName: z.string().trim().min(1, "Informe o nome da loja").max(80),
        cnpj: z.string().trim().max(20),
        seminovoNote: z.string().trim().min(1, "Informe a observação").max(300),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("store_settings").upsert({
      key: KEY,
      value: data,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error("Só administradores e gerentes podem alterar as configurações.");
    return { ok: true };
  });
