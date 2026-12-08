/** Catálogo em três níveis: modelo → variação (cor + tamanho) → compra. Regras puras. */

export interface CostLine {
  quantity: number;
  /** Valor pago pelas peças da linha (já com a parte do frete, se houver). */
  total: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Custo médio ponderado das compras recebidas; null quando não há compra. */
export function weightedAverageCost(lines: readonly CostLine[]): number | null {
  const qty = lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0);
  if (qty <= 0) return null;
  return round2(lines.reduce((s, l) => s + (Number(l.total) || 0), 0) / qty);
}

export interface SupplierPurchase extends CostLine {
  supplier: string | null;
  /** Data da compra (AAAA-MM-DD). */
  date: string;
}

export interface SupplierCost {
  supplier: string;
  quantity: number;
  /** Custo médio ponderado por peça neste fornecedor. */
  average: number;
  /** Custo por peça na compra mais recente. */
  lastUnit: number;
  lastDate: string;
  /** Menor custo médio entre os fornecedores (só marca quando há mais de um). */
  cheapest: boolean;
}

/** Custo de cada fornecedor nas compras recebidas, do mais barato para o mais caro. */
export function supplierCosts(purchases: readonly SupplierPurchase[]): SupplierCost[] {
  const by = new Map<string, SupplierPurchase[]>();
  for (const p of purchases) {
    if ((Number(p.quantity) || 0) <= 0) continue;
    const key = p.supplier?.trim() || "Sem fornecedor";
    by.set(key, [...(by.get(key) ?? []), p]);
  }
  const rows = [...by.entries()].map(([supplier, lines]) => {
    const last = [...lines].sort((a, b) => a.date.localeCompare(b.date)).at(-1)!;
    return {
      supplier,
      quantity: lines.reduce((s, l) => s + Number(l.quantity), 0),
      average: weightedAverageCost(lines) ?? 0,
      lastUnit: round2(Number(last.total) / Number(last.quantity)),
      lastDate: last.date,
      cheapest: false,
    };
  });
  rows.sort((a, b) => a.average - b.average || a.supplier.localeCompare(b.supplier));
  const first = rows[0];
  if (first && rows.length > 1 && rows[1]!.average > first.average) first.cheapest = true;
  return rows;
}

/**
 * Nome da variação a partir do modelo: a cor entra antes do código do modelo
 * ("Vestido Longo Bordado VL07" + Verde → "Vestido Longo Bordado Verde VL07").
 */
export function variationName(modelName: string, color?: string | null): string {
  const name = modelName.trim();
  const c = color?.trim();
  if (!c || name.toLowerCase().split(/\s+/).includes(c.toLowerCase())) return name;
  const m = /^(.*\S)\s+([A-Z]{2}\d{2})$/.exec(name);
  return m ? `${m[1]} ${c} ${m[2]}` : `${name} ${c}`;
}

/** Estoque total do modelo = soma das variações. */
export const modelStock = (variations: readonly { stock?: number | null }[]) =>
  variations.reduce((s, v) => s + Number(v.stock ?? 0), 0);

/** SKU antigo, com código de fornecedor (VE-F01-...): nunca é regerado. */
export const isLegacySku = (sku?: string | null) => /^VE-F\d+-/i.test(sku ?? "");

/** Texto curto de uma variação para listas de escolha. */
export function variationLabel(v: {
  name: string;
  color?: string | null;
  size?: string | null;
  sku?: string | null;
}): string {
  return [v.name, v.color, v.size && `Tam. ${v.size}`, v.sku].filter(Boolean).join(" · ");
}
