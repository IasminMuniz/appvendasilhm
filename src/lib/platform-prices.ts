/** Preços de um produto por plataforma e a margem estimada de cada um. */
import { shopeeFee } from "./sales";

export const PLATFORMS = [
  "Shopee",
  "Mercado Livre Clássico",
  "Mercado Livre Premium",
  "Mercado Livre Grátis",
  "Pessoal",
] as const;

/** Taxas do Mercado Livre, guardadas nas configurações da loja (`store_settings.platform_fees`). */
export type PlatformFees = {
  /** % do anúncio Clássico (roupas, calçados e bolsas). */
  mlClassicoPct: number;
  /** % do anúncio Premium. */
  mlPremiumPct: number;
  /** Custo fixo por peça abaixo de `mlFixedBelow`, em R$. */
  mlFixed: number;
  mlFixedBelow: number;
};
export const DEFAULT_PLATFORM_FEES: PlatformFees = { mlClassicoPct: 14, mlPremiumPct: 19, mlFixed: 6, mlFixedBelow: 79 };

export function normalizePlatformFees(raw: unknown): PlatformFees {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const pick = (key: keyof PlatformFees) => {
    const n = Number(r[key]);
    return r[key] != null && Number.isFinite(n) && n >= 0 ? n : DEFAULT_PLATFORM_FEES[key];
  };
  return { mlClassicoPct: pick("mlClassicoPct"), mlPremiumPct: pick("mlPremiumPct"), mlFixed: pick("mlFixed"), mlFixedBelow: pick("mlFixedBelow") };
}

export type PlatformPrice = {
  platform: string;
  price: number;
  /** Taxa digitada à mão; null = calculada automaticamente pela plataforma. */
  fee: number | null;
  /** Publicidade antiga preservada, mas excluída da estimativa; lançar somente em Despesas. */
  ads: number;
  /** Frete pago pela loja por peça, em R$. */
  freight: number;
  /** Outros custos por peça, em R$. */
  other: number;
  /** Descrição livre do custo adicional (ex.: parcelamento no Mercado Pago). */
  otherDescription?: string;
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const money = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? round2(n) : 0;
};

/**
 * Taxa automática da plataforma para uma peça vendida por este preço.
 * Mercado Livre: % do tipo de anúncio + custo fixo abaixo do limite (50% do preço abaixo de R$ 12,50);
 * o anúncio Grátis e a venda Pessoal não têm taxa.
 */
export function platformFee(platform: string, price: number, fees: PlatformFees = DEFAULT_PLATFORM_FEES): number {
  if (price <= 0) return 0;
  if (platform === "Shopee") return shopeeFee(price);
  if (platform.startsWith("Mercado Livre") && platform !== "Mercado Livre Grátis") {
    const pct = platform === "Mercado Livre Premium" ? fees.mlPremiumPct : fees.mlClassicoPct;
    const fixed = price >= fees.mlFixedBelow ? 0 : price < 12.5 ? price / 2 : fees.mlFixed;
    return round2((price * pct) / 100 + fixed);
  }
  return 0;
}

/** Lucro e margem de uma plataforma: preço − taxa − frete − outros − custo. */
export function calcPlatformPrice(row: PlatformPrice, cost: number, fees: PlatformFees = DEFAULT_PLATFORM_FEES) {
  const fee = row.fee ?? platformFee(row.platform, row.price, fees);
  const profit = round2(row.price - fee - row.freight - row.other - cost);
  const margin = row.price > 0 ? round2((profit / row.price) * 100) : 0;
  return { fee, profit, margin };
}

/** Lê a lista salva; produto antigo (sem lista) vira uma linha "Pessoal" com o preço atual. */
export function normalizePlatformPrices(raw: unknown, fallbackPrice: number): PlatformPrice[] {
  const rows = (Array.isArray(raw) ? raw : [])
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => ({
      platform: typeof r["platform"] === "string" && r["platform"] ? r["platform"] : "Pessoal",
      price: money(r["price"]),
      fee: r["fee"] == null || r["fee"] === "" ? null : money(r["fee"]),
      ads: money(r["ads"]),
      freight: money(r["freight"]),
      other: money(r["other"]),
      ...(typeof r["otherDescription"] === "string" ? { otherDescription: r["otherDescription"] } : {}),
    }));
  if (rows.length) return rows;
  return [{ platform: "Pessoal", price: money(fallbackPrice), fee: null, ads: 0, freight: 0, other: 0 }];
}
