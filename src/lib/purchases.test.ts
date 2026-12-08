import { describe, expect, it } from "vitest";
import {
  freightExpenseAction,
  purchaseInterest,
  purchaseInterestTotal,
  purchasePayable,
} from "./purchases";

describe("compras com juros", () => {
  it("valor a pagar em branco é igual ao valor real, sem juros", () => {
    expect(purchasePayable({ amount: 300, amount_to_pay: null })).toBe(300);
    expect(purchasePayable({ amount: 300, amount_to_pay: "" })).toBe(300);
    expect(purchaseInterest({ amount: 300 })).toMatchObject({ interest: 0, percent: 0, kind: "nenhum" });
  });
  it("juros em R$ e em % = (valor a pagar ÷ valor real − 1) × 100", () => {
    expect(purchaseInterest({ amount: 300, amount_to_pay: 330 })).toEqual({
      real: 300,
      payable: 330,
      interest: 30,
      percent: 10,
      kind: "juros",
    });
  });
  it("valor a pagar menor que o real é desconto na compra", () => {
    expect(purchaseInterest({ amount: 300, amount_to_pay: 285 })).toMatchObject({
      interest: -15,
      percent: -5,
      kind: "desconto",
    });
  });
  it("Juros de compras soma só os juros e ignora compras canceladas", () => {
    expect(
      purchaseInterestTotal([
        { amount: 300, amount_to_pay: 330, status: "Recebido" },
        { amount: 100, amount_to_pay: 90, status: "Recebido" },
        { amount: 100, amount_to_pay: 150, status: "Cancelado" },
        { amount: 75, status: "Recebido" },
      ]),
    ).toBe(30);
  });
});

describe("frete pago pela loja vai só para Despesas", () => {
  it("loja paga: cria a despesa, ou substitui a anterior em vez de duplicar", () => {
    expect(freightExpenseAction("loja", null)).toBe("create");
    expect(freightExpenseAction("loja", { status: "Pendente" })).toBe("replace");
  });
  it("cliente paga: remove a despesa não paga e não mexe na que já foi paga", () => {
    expect(freightExpenseAction("cliente", null)).toBe("none");
    expect(freightExpenseAction("cliente", { status: "Pendente" })).toBe("remove");
    expect(freightExpenseAction("cliente", { status: "Pago" })).toBe("blocked");
  });
});
