/** Recibo de venda: montagem e texto puro. Nunca inclui custo, margem nem lucro. */
import { formatStoreDate, formatStoreDateTime } from "@/lib/store-dates";

export interface ReceiptSettings {
  storeName: string;
  /** CNPJ do MEI; em branco não aparece no recibo. */
  cnpj: string;
  /** Observação exibida só quando há item seminovo. */
  seminovoNote: string;
}
export const DEFAULT_RECEIPT_SETTINGS: ReceiptSettings = {
  storeName: "iaslu_hm",
  cnpj: "",
  seminovoNote: "Peças seminovas são vendidas no estado em que se encontram.",
};

export function normalizeReceiptSettings(raw: unknown): ReceiptSettings {
  const v = (raw ?? {}) as Record<string, unknown>;
  const text = (k: string) => (typeof v[k] === "string" ? (v[k] as string).trim() : "");
  return {
    storeName: text("storeName") || DEFAULT_RECEIPT_SETTINGS.storeName,
    cnpj: text("cnpj"),
    seminovoNote: text("seminovoNote") || DEFAULT_RECEIPT_SETTINGS.seminovoNote,
  };
}

export interface ReceiptItem {
  name: string;
  type: string;
  size: string;
  condition: string;
  quantity: number;
  total: number;
}

/** Parcela combinada com a cliente (data e valor); lida da venda, sempre atual. */
export interface ReceiptPayment {
  number: number;
  amount: number;
  /** Data combinada (AAAA-MM-DD). */
  dueDate: string;
  /** Data em que foi recebida; vazio = ainda a pagar. */
  paidAt: string;
}

export interface ReceiptData {
  id: string;
  number: number;
  issuedAt: string;
  saleDate: string;
  orderId: string | null;
  saleCode: string;
  status: string;
  customer: { name: string; phone: string; cpf: string };
  items: ReceiptItem[];
  /** Desconto da venda em R$ (0 = sem desconto). */
  discount: number;
  /** Valor final pago pelo cliente (já com desconto). */
  total: number;
  paymentMethod: string;
  /** Parcelas da venda, em ordem; vazio quando a venda não tem parcelas registradas. */
  payments: ReceiptPayment[];
  deliveryMethod: string;
  deliveryPlace: string;
  deliveryDate: string;
  /** Settings captured at issuance; later configuration changes do not rewrite it. */
  issuedSettings?: ReceiptSettings;
}

/** Use only the receipt's captured, public fields; status cancellation remains live. */
export function frozenReceipt(base: ReceiptData, raw: unknown, currentStatus: string): ReceiptData {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const v = raw as Record<string, unknown>;
  if (!Array.isArray(v["items"]) || typeof v["customer"] !== "object" || !v["customer"]) return base;
  const customer = v["customer"] as Record<string, unknown>;
  const text = (key: string) => typeof v[key] === "string" ? v[key] as string : "";
  const customerText = (key: string) => typeof customer[key] === "string" ? customer[key] as string : "";
  return {
    ...base, saleDate: text("saleDate") || base.saleDate, saleCode: text("saleCode"),
    status: currentStatus === "cancelado" ? "cancelado" : text("status"),
    customer: { name: customerText("name"), phone: customerText("phone"), cpf: customerText("cpf") },
    items: v["items"].filter((i): i is Record<string, unknown> => !!i && typeof i === "object").map(i => ({
      name: String(i["name"] ?? "Produto"), type: String(i["type"] ?? "Vestido"), size: String(i["size"] ?? ""), condition: String(i["condition"] ?? "Novo"), quantity: Number(i["quantity"] ?? 0), total: Number(i["total"] ?? 0),
    })),
    discount: Number(v["discount"] ?? 0), total: Number(v["total"] ?? base.total),
    paymentMethod: text("paymentMethod"), deliveryMethod: text("deliveryMethod"), deliveryPlace: text("deliveryPlace"), deliveryDate: text("deliveryDate"),
    issuedSettings: normalizeReceiptSettings(v["settings"]),
  };
}

export const METRO_DELIVERY = "Estação do metrô";
export const receiptCode = (n: number) => String(n).padStart(6, "0");
export const conditionLabel = (c?: string | null) => (c === "seminovo" ? "Seminovo" : "Novo");
export const money = (n: number) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");

export const hasDiscount = (d: Pick<ReceiptData, "discount">) => Number(d.discount) > 0;
/** Soma dos itens a preço de tabela (antes do desconto). */
export const receiptSubtotal = (d: Pick<ReceiptData, "total" | "discount">) =>
  Math.round((Number(d.total) + Number(d.discount || 0)) * 100) / 100;
/** Linha de valor do recibo: só o total pago; o desconto nunca aparece para o cliente. */
export const receiptTotals = (d: Pick<ReceiptData, "total" | "discount">): [string, string][] => [
  ["Total", money(d.total)],
];
/**
 * Itens como o cliente vê: com desconto, o valor de cada item é repartido na proporção
 * para a soma bater com o total pago (o último item absorve os centavos).
 */
export function receiptItems(d: Pick<ReceiptData, "items" | "total" | "discount">): ReceiptItem[] {
  const listed = d.items.reduce((s, i) => s + Number(i.total), 0);
  if (!hasDiscount(d) || listed <= 0) return d.items;
  let left = Math.round(Number(d.total) * 100);
  return d.items.map((i, idx) => {
    const cents = idx === d.items.length - 1 ? left : Math.round((Number(i.total) / listed) * Number(d.total) * 100);
    left -= cents;
    return { ...i, total: cents / 100 };
  });
}

/** Parcelamento e datas de pagamento, iguais na tela, no PDF e no texto copiado. */
export function receiptPayments(d: Pick<ReceiptData, "payments">): { plan: string; lines: string[] } | null {
  const list = d.payments;
  const only = list[0];
  if (!only) return null;
  if (list.length === 1) {
    return {
      plan: "À vista",
      lines: [only.paidAt ? `Pago em ${formatStoreDate(only.paidAt)}` : `Data de pagamento: ${formatStoreDate(only.dueDate)}`],
    };
  }
  return {
    plan: `${list.length}x`,
    lines: list.map((p, idx) =>
      `${idx + 1}ª parcela: ${money(p.amount)} - ${p.paidAt ? `paga em ${formatStoreDate(p.paidAt)}` : `vence em ${formatStoreDate(p.dueDate)}`}`),
  };
}

export const isCancelled = (d: Pick<ReceiptData, "status">) => d.status === "cancelado";
export const isMetroDelivery = (d: Pick<ReceiptData, "deliveryMethod">) =>
  d.deliveryMethod === METRO_DELIVERY;
export const hasSeminovo = (d: Pick<ReceiptData, "items">) =>
  d.items.some((i) => i.condition === "Seminovo");

/** Descrição curta do item: tipo, tamanho e condição. */
export const itemDetails = (i: ReceiptItem) =>
  [i.type, i.size && `Tam. ${i.size}`, i.condition].filter(Boolean).join(" · ");

/** Recibo em texto puro, para enviar por WhatsApp. */
export function receiptText(d: ReceiptData, s: ReceiptSettings): string {
  const lines = [
    isCancelled(d) ? "RECIBO DE VENDA - CANCELADO" : "RECIBO DE VENDA",
    s.storeName,
    ...(s.cnpj ? [`CNPJ: ${s.cnpj}`] : []),
    "",
    `Recibo nº ${receiptCode(d.number)}`,
    `Data da venda: ${formatStoreDateTime(d.saleDate)}`,
    "",
    `Cliente: ${d.customer.name || "-"}`,
    ...(d.customer.phone ? [`Telefone: ${d.customer.phone}`] : []),
    ...(d.customer.cpf ? [`CPF: ${d.customer.cpf}`] : []),
    "",
    "Itens:",
    ...receiptItems(d).map((i) => `- ${i.quantity}x ${i.name} (${itemDetails(i)}): ${money(i.total)}`),
    "",
    ...receiptTotals(d).map(([l, v]) => `${l}: ${v}`),
    `Pagamento: ${d.paymentMethod || "-"}`,
  ];
  const pay = receiptPayments(d);
  if (pay) lines.push(`Parcelamento: ${pay.plan}`, ...pay.lines);
  if (isMetroDelivery(d) && (d.deliveryPlace || d.deliveryDate)) {
    lines.push("");
    if (d.deliveryPlace) lines.push(`Local de entrega: ${d.deliveryPlace}`);
    if (d.deliveryDate) lines.push(`Data de entrega: ${formatStoreDate(d.deliveryDate)}`);
  }
  if (hasSeminovo(d)) lines.push("", `Obs.: ${s.seminovoNote}`);
  return lines.join("\n");
}
