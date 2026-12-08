/** Compras: valor real (itens), valor a pagar (ex.: cartão com juros) e juros. */

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface PurchaseAmounts {
  /** Valor real da compra: soma dos itens (+ frete da compra). Forma o custo médio. */
  amount: number | string | null;
  /** Valor a pagar; nulo/em branco = igual ao valor real. É a saída do Caixa. */
  amount_to_pay?: number | string | null;
}

/** Valor a pagar efetivo: o digitado ou, em branco, o valor real. */
export function purchasePayable(p: PurchaseAmounts): number {
  const real = Number(p.amount ?? 0) || 0;
  const raw = p.amount_to_pay;
  if (raw == null || raw === "") return r2(real);
  const v = Number(raw);
  return Number.isFinite(v) && v >= 0 ? r2(v) : r2(real);
}

/**
 * Juros da compra: R$ = valor a pagar − valor real; % = (valor a pagar ÷ valor real − 1) × 100.
 * Valor a pagar menor que o real é desconto na compra (valores negativos).
 */
export function purchaseInterest(p: PurchaseAmounts) {
  const real = r2(Number(p.amount ?? 0) || 0);
  const payable = purchasePayable(p);
  const interest = r2(payable - real);
  const percent = real > 0 ? r2((payable / real - 1) * 100) : 0;
  const kind: "juros" | "desconto" | "nenhum" =
    interest > 0 ? "juros" : interest < 0 ? "desconto" : "nenhum";
  return { real, payable, interest, percent, kind };
}

/** Total de "Juros de compras" (só juros; desconto na compra não abate). Canceladas ficam fora. */
export function purchaseInterestTotal(rows: (PurchaseAmounts & { status?: string | null })[]): number {
  return r2(
    rows
      .filter((p) => p.status !== "Cancelado")
      .reduce((s, p) => s + Math.max(0, purchaseInterest(p).interest), 0),
  );
}

/** Categoria da despesa criada quando a loja paga o frete de uma venda. */
export const FREIGHT_EXPENSE_CATEGORY = "Frete/entrega";

/**
 * Frete pago pela loja vai só para Despesas (nunca para a venda).
 * - loja paga: cria a despesa de frete da venda ou substitui a anterior (não duplica);
 * - cliente paga: remove a despesa de frete ainda não paga; se já foi paga, não mexe e avisa.
 */
export function freightExpenseAction(
  quemPaga: "loja" | "cliente",
  existing: { status?: string | null } | null,
): "create" | "replace" | "remove" | "blocked" | "none" {
  if (quemPaga === "loja") return existing ? "replace" : "create";
  if (!existing) return "none";
  return existing.status === "Pago" ? "blocked" : "remove";
}
