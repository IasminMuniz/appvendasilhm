/** Regras de venda da loja: canais, taxas, lucro e margem. */
export const CHANNELS = [
  "Shopee",
  "Facebook",
  "Instagram",
  "WhatsApp Business",
  "Indicação (boca a boca)",
  "Venda direta (família e amigos)",
] as const;
export const PAYMENT_METHODS = [
  "Pix",
  "Cartão de crédito",
  "Cartão de débito",
  "Dinheiro",
  "Pago pela Shopee",
] as const;
/** Formas de pagamento das vendas: as gerais + as do Nubank PJ, para separar as taxas. */
export const SALE_PAYMENT_METHODS = [
  ...PAYMENT_METHODS,
  "Tap to Pay (Nubank)",
  "Link de pagamento (Nubank)",
] as const;
export const DELIVERY_METHODS = [
  "Shopee",
  "Correios/plataforma de frete",
  "Estação do metrô",
  "Retirada",
] as const;
export const OTHER_COST_TYPES = [
  "Shopee Ads",
  "Ads Fácil",
  "Impulsionamento Facebook/Instagram/Marketplace",
  "Taxa de cartão",
  "Frete/entrega",
  "Outro",
] as const;

/** Tipos de embalagem que podem ser marcados na venda; o valor de cada um fica nas configurações. */
export interface PackagingItem {
  id: string;
  name: string;
  price: number;
}
export const DEFAULT_PACKAGING_ITEMS: PackagingItem[] = [
  { id: "sacola_transparente", name: "Sacola plástica transparente", price: 0 },
  { id: "sacola_rosa", name: "Sacola rosa (de carregar)", price: 0 },
  { id: "sacola_postagem", name: "Sacola preta de postagem (Correios)", price: 0 },
];

/** Junta os valores salvos com a lista padrão (mantém os três tipos sempre na tela). */
export function normalizePackagingItems(raw: unknown): PackagingItem[] {
  const saved = Array.isArray(raw) ? (raw as Partial<PackagingItem>[]) : [];
  return DEFAULT_PACKAGING_ITEMS.map((d) => {
    const n = Number(saved.find((x) => x?.id === d.id)?.price);
    return { ...d, price: Number.isFinite(n) && n >= 0 ? n : d.price };
  });
}

/** Custo padrão de embalagem por peça, usado se a configuração da loja não estiver disponível. */
export const DEFAULT_PACKAGING_COST = 1.84;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Taxa da Shopee por faixa de preço unitário da peça. */
export function shopeeFee(price: number): number {
  if (price <= 0) return 0;
  if (price < 80) return round2(price * 0.2 + 4.5);
  if (price < 100) return round2(price * 0.14 + 16);
  if (price < 200) return round2(price * 0.14 + 20);
  return round2(price * 0.14 + 26);
}

export interface SaleItem {
  unit_price: number;
  quantity: number;
}

/** Ao trocar a variação, usa sempre o preço atual dela e preserva os demais dados do item. */
export function selectSaleProduct<T extends SaleItem & { product_id: string }>(
  item: T,
  productId: string,
  products: readonly { id: string; price: number | null }[],
): T {
  const product = products.find((p) => p.id === productId);
  return { ...item, product_id: productId, unit_price: Number(product?.price ?? 0) };
}

/** Taxa do canal: zerada para não ser descontada no resumo e no lucro. */
export function channelFee(_channel: string | null | undefined, _items: SaleItem[]): number {
  return 0;
}

/** Desconto da venda em R$: nunca negativo nem maior que o valor da venda (tabela). */
export function clampDiscount(gross: number, discount: number): number {
  const d = Number.isFinite(discount) ? discount : 0;
  return round2(Math.min(Math.max(d, 0), Math.max(gross, 0)));
}

/** % equivalente do desconto (desconto ÷ valor da venda), com 2 casas. */
export function discountPercent(gross: number, discount: number): number {
  return gross > 0 ? round2((clampDiscount(gross, discount) / gross) * 100) : 0;
}

/** Reparte o desconto entre os itens na proporção do preço (base da taxa por peça da Shopee). */
export function discountedItems(items: SaleItem[], discount: number): SaleItem[] {
  const gross = items.reduce((s, i) => s + Number(i.unit_price) * Number(i.quantity), 0);
  const d = clampDiscount(gross, discount);
  if (d <= 0 || gross <= 0) return items;
  const factor = (gross - d) / gross;
  return items.map((i) => ({ ...i, unit_price: Number(i.unit_price) * factor }));
}

export interface SaleCalc {
  /** Valor da venda (tabela): soma dos itens. */
  gross: number;
  /** Desconto aplicado, em R$. */
  discount: number;
  /** Valor final cobrado do cliente (tabela − desconto). */
  price: number;
  channelFee: number;
  packaging: number;
  /** Valor separado para outros fins (% obrigatório de toda venda, definido no Caixa). */
  reserve: number;
  /** Reserva para o DAS (zerada). */
  tax: number;
  profit: number;
  margin: number;
  /** Valor final abaixo do custo dos produtos. */
  belowCost: boolean;
}

/**
- Outros fins, lucro e margem são calculados sobre o valor final (já com desconto).
- Lucro = valor final − outros custos − custo dos produtos − embalagem − outros fins.
- Outros custos e embalagem só existem em vendas antigas; hoje ficam em Despesas.
 */
export function calcSale(p: {
  items: SaleItem[];
  channel?: string | null;
  /** Desconto em R$ sobre a soma dos itens (padrão 0). */
  discount?: number;
  otherCosts: number;
  productCost: number;
  packagingCost?: number;
  /** Embalagem total já gravada na venda (vendas antigas); substitui o valor por peça. */
  packagingTotal?: number;
  /** % do valor da venda separado para outros fins (padrão 0). */
  reservePct?: number;
  /** R$ separado desta venda para o DAS (ignorado). */
  taxPerSale?: number;
}): SaleCalc {
  const gross = round2(p.items.reduce((s, i) => s + Number(i.unit_price) * Number(i.quantity), 0));
  const discount = clampDiscount(gross, p.discount ?? 0);
  const price = round2(gross - discount);
  const pieces = p.items.reduce((s, i) => s + Number(i.quantity), 0);
  const fee = 0;
  const packaging =
    p.packagingTotal != null
      ? round2(p.packagingTotal)
      : round2((p.packagingCost ?? DEFAULT_PACKAGING_COST) * pieces);
  const reserve = round2((price * (p.reservePct ?? 0)) / 100);
  const tax = 0;
  const profit = round2(price - p.otherCosts - p.productCost - packaging - reserve);
  const margin = price > 0 ? round2((profit / price) * 100) : 0;
  const belowCost = gross > 0 && price < round2(p.productCost);
  return { gross, discount, price, channelFee: fee, packaging, reserve, tax, profit, margin, belowCost };
}

export const SALE_STATUSES = [
  { value: "novo", label: "Novo" },
  { value: "reservado", label: "Reservado" },
  { value: "pago", label: "Pago" },
  { value: "entregue", label: "Entregue" },
  { value: "cancelado", label: "Cancelado" },
] as const;

/** Status em que o estoque deve estar baixado. */
/** Toda venda tira a peça do estoque assim que é lançada; só a venda cancelada devolve. */
export const STOCK_OUT_STATUSES = ["novo", "reservado", "pago", "entregue"];
export const takesStock = (status: string | null | undefined) => status !== "cancelado";

/** Código da venda exibido na tela: V-0001, V-0002... */
export const saleCode = (n: number) => `V-${String(n).padStart(4, "0")}`;

/** Lucro e margem a partir dos valores já gravados na venda (sem taxa de canal e sem DAS). */
export function profitOf(o: {
  total: number;
  channelFee: number;
  otherCosts: number;
  productCost: number;
  packaging: number;
  reservePct: number;
  /** R$ separado da venda para o DAS (ignorado). */
  taxPerSale?: number;
}) {
  const reserve = round2((o.total * o.reservePct) / 100);
  const profit = round2(
    o.total - o.otherCosts - o.productCost - o.packaging - reserve,
  );
  return { profit, margin: o.total > 0 ? round2((profit / o.total) * 100) : 0 };
}

/**
- Embalagem só conta quando foi marcada na venda (coluna uses_packaging).
- Enquanto a coluna não existir no banco, vendas feitas até AUTO_PACKAGING_UNTIL
- (que receberam embalagem automática) contam como sem embalagem.
 */
export const AUTO_PACKAGING_UNTIL = "2026-11-22T23:30:00Z";
export function effectivePackaging(o: {
  packaging_cost?: number | null;
  created_at?: string | null;
  uses_packaging?: boolean | null;
}): number {
  if (typeof o.uses_packaging === "boolean")
    return o.uses_packaging ? Number(o.packaging_cost ?? 0) : 0;
  if (o.created_at && new Date(o.created_at).getTime() < Date.parse(AUTO_PACKAGING_UNTIL)) return 0;
  return Number(o.packaging_cost ?? 0);
}
