import { describe, expect, it } from "vitest";
import { frozenReceipt, type ReceiptData } from "./receipt";
import { rebalanceInstallments } from "./payments";
import { stockWithBaseline } from "./stock";

const issued: ReceiptData = { id: "receipt", number: 1, issuedAt: "2026-12-08T19:00:00Z", saleDate: "2026-12-08T18:00:00Z", orderId: "sale", saleCode: "V-0001", status: "pago", customer: { name: "Ana", phone: "11988887777", cpf: "" }, items: [{ name: "Vestido", type: "Vestido", size: "G", condition: "Novo", quantity: 1, total: 100 }], discount: 10, total: 90, paymentMethod: "Pix", payments: [], deliveryMethod: "Retirada", deliveryPlace: "", deliveryDate: "" };
describe("preservação na edição", () => {
  it("recibo conserva cliente, itens, valores e datas capturados, mesmo após editar a origem", () => {
    const r = frozenReceipt({ ...issued, total: 200, customer: { name: "Outra cliente", phone: "", cpf: "" }, items: [] }, issued, "entregue");
    expect(r.customer.name).toBe("Ana"); expect(r.items).toEqual(issued.items);
    expect(r.total).toBe(90); expect(r.discount).toBe(10); expect(r.saleDate).toBe("2026-12-08T18:00:00Z"); expect(r.number).toBe(1);
  });
  it("cancelamento continua visível sem mudar o valor emitido", () => {
    const r = frozenReceipt(issued, issued, "cancelado");
    expect(r.status).toBe("cancelado"); expect(r.total).toBe(90);
  });
  it("configurações da emissão não são substituídas", () => {
    expect(frozenReceipt(issued, { ...issued, settings: { storeName: "Loja da emissão", cnpj: "", seminovoNote: "Nota original" } }, "pago").issuedSettings?.storeName).toBe("Loja da emissão");
  });
  it("recibo nunca incorpora custo, lucro ou margem da origem", () => {
    const r = frozenReceipt(issued, { ...issued, cost: 50, profit: 25, margin: 30 }, "pago");
    expect(r).not.toHaveProperty("cost"); expect(r).not.toHaveProperty("profit"); expect(r).not.toHaveProperty("margin");
  });
  it("parcela recebida não muda e só a pendente recebe a diferença", () => {
    expect(rebalanceInstallments([{ id: "paid", number: 1, amount: 50, status: "Pago" }, { id: "open", number: 2, amount: 50, status: "Pendente" }], 180)).toEqual([{ id: "open", amount: 130 }]);
  });
  it("não permite reduzir o total abaixo do recebido", () => {
    expect(() => rebalanceInstallments([{ id: "paid", number: 1, amount: 50, status: "Pago" }, { id: "open", number: 2, amount: 50, status: "Pendente" }], 40)).toThrow(/já recebido/);
  });
  it("base preserva saldo digitado antes da primeira compra", () => {
    expect(stockWithBaseline(5, 10, 2)).toBe(13);
  });
  it("editar quantidade aplica só a diferença e recontar não repete a saída", () => {
    expect(stockWithBaseline(5, 10, 1)).toBe(14);
    expect(stockWithBaseline(5, 10, 2)).toBe(13);
    expect(stockWithBaseline(5, 10, 2)).toBe(13);
  });
  it("cancelar a compra conserva a base e desconta vendas restantes", () => {
    expect(stockWithBaseline(5, 0, 2)).toBe(3);
  });
});