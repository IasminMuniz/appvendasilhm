/** Preços de um produto por plataforma e a margem estimada de cada um. */
import { shopeeFee } from "./sales";

export const PLATFORMS = ["Shopee", "Mercado Livre", "Pessoal"] as const;

/** Taxa do Mercado Livre usada no cálculo automático (anúncio Clássico). */
export const MERCADO_LIVRE_FEE = { pct: 14, fixed: 6.5, fixedBelow: 79 };

export type PlatformPrice = {
  platform: string;
  price: number;
  /** Taxa digitada à mão; null = calculada automaticamente pela plataforma. */
  fee: number | null;
  /** Publicidade por peça, em R$. */
  ads: number;
  /** Frete pago pela loja por peça, em R$. */
  freight: number;
  /** Outros custos por peça, em R$. */
  other: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const money = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? round2(n) : 0;
};

/** Taxa automática da plataforma para uma peça vendida por este preço. */
export function platformFee(platform: string, price: number): number {
  if (price <= 0) return 0;
  if (platform === "Shopee") return shopeeFee(price);
  if (platform === "Mercado Livre") {
    const { pct, fixed, fixedBelow } = MERCADO_LIVRE_FEE;
    return round2((price * pct) / 100 + (price < fixedBelow ? fixed : 0));
  }
  return 0;
}

/** Lucro e margem de uma plataforma: preço − taxa − publicidade − frete − outros − custo. */
export function calcPlatformPrice(row: PlatformPrice, cost: number) {
  const fee = row.fee ?? platformFee(row.platform, row.price);
  const profit = round2(row.price - fee - row.ads - row.freight - row.other - cost);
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
    }));
  if (rows.length) return rows;
  return [{ platform: "Pessoal", price: money(fallbackPrice), fee: null, ads: 0, freight: 0, other: 0 }];
}
