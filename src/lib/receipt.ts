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
  deliveryMethod: string;
  deliveryPlace: string;
  deliveryDate: string;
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
/** Linhas de valor do recibo: sem desconto, só o total; com desconto, subtotal, desconto e total pago. */
export const receiptTotals = (d: Pick<ReceiptData, "total" | "discount">): [string, string][] =>
  hasDiscount(d)
    ? [
        ["Subtotal", money(receiptSubtotal(d))],
        ["Desconto", `- ${money(d.discount)}`],
        ["Total pago", money(d.total)],
      ]
    : [["Total", money(d.total)]];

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
    ...d.items.map((i) => `- ${i.quantity}x ${i.name} (${itemDetails(i)}): ${money(i.total)}`),
    "",
    ...receiptTotals(d).map(([l, v]) => `${l}: ${v}`),
    `Pagamento: ${d.paymentMethod || "-"}`,
  ];
  if (isMetroDelivery(d) && (d.deliveryPlace || d.deliveryDate)) {
    lines.push("");
    if (d.deliveryPlace) lines.push(`Local de entrega: ${d.deliveryPlace}`);
    if (d.deliveryDate) lines.push(`Data de entrega: ${formatStoreDate(d.deliveryDate)}`);
  }
  if (hasSeminovo(d)) lines.push("", `Obs.: ${s.seminovoNote}`);
  return lines.join("\n");
}
