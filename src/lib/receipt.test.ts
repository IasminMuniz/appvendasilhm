import { describe, expect, it } from "vitest";
import { DEFAULT_RECEIPT_SETTINGS, type ReceiptData, normalizeReceiptSettings, receiptCode, receiptItems, receiptText } from "./receipt";

const base: ReceiptData = {
  id: "r1",
  number: 7,
  issuedAt: "2026-12-07T15:00:00Z",
  saleDate: "2026-12-05T18:30:00Z",
  orderId: "o1",
  saleCode: "V-0003",
  status: "pago",
  customer: { name: "Maria Souza", phone: "(11) 98888-7777", cpf: "" },
  items: [{ name: "Vestido Midi VT21", type: "Vestido", size: "M", condition: "Novo", quantity: 1, total: 120 }],
  discount: 0,
  total: 120,
  paymentMethod: "Pix",
  payments: [],
  deliveryMethod: "Estação do metrô",
  deliveryPlace: "Estação Tatuapé",
  deliveryDate: "2026-12-10",
};

describe("recibo de venda", () => {
  it("texto traz loja, número, cliente, itens, total, pagamento e entrega no Metrô", () => {
    const t = receiptText(base, DEFAULT_RECEIPT_SETTINGS);
    expect(t.split("\n")[0]).toBe("RECIBO DE VENDA");
    expect(t).toContain("iaslu_hm");
    expect(t).toContain("Recibo nº 000007");
    expect(t).toContain("Cliente: Maria Souza");
    expect(t).toContain("Telefone: (11) 98888-7777");
    expect(t).toContain("- 1x Vestido Midi VT21 (Vestido · Tam. M · Novo): R$ 120,00");
    expect(t).toContain("Total: R$ 120,00");
    expect(t).toContain("Pagamento: Pix");
    expect(t).toContain("Local de entrega: Estação Tatuapé");
    expect(t).toContain("Data de entrega: 10/12/2026");
  });

  it("não mostra custo, margem nem lucro", () => {
    const t = receiptText(base, DEFAULT_RECEIPT_SETTINGS).toLowerCase();
    for (const word of ["custo", "margem", "lucro"]) expect(t).not.toContain(word);
  });

  it("CNPJ e CPF só aparecem quando preenchidos", () => {
    expect(receiptText(base, DEFAULT_RECEIPT_SETTINGS)).not.toMatch(/CNPJ|CPF/);
    const t = receiptText(
      { ...base, customer: { ...base.customer, cpf: "123.456.789-09" } },
      { ...DEFAULT_RECEIPT_SETTINGS, cnpj: "12.345.678/0001-90" },
    );
    expect(t).toContain("CNPJ: 12.345.678/0001-90");
    expect(t).toContain("CPF: 123.456.789-09");
  });

  it("observação de seminovo só com item Seminovo", () => {
    const note = "Peças seminovas são vendidas no estado em que se encontram.";
    expect(receiptText(base, DEFAULT_RECEIPT_SETTINGS)).not.toContain(note);
    const semi = { ...base, items: [{ ...base.items[0]!, condition: "Seminovo" }] };
    expect(receiptText(semi, DEFAULT_RECEIPT_SETTINGS)).toContain(`Obs.: ${note}`);
  });

  it("venda cancelada aparece como CANCELADO", () => {
    expect(receiptText({ ...base, status: "cancelado" }, DEFAULT_RECEIPT_SETTINGS).split("\n")[0]).toContain("CANCELADO");
  });

  it("entrega só aparece quando é no Metrô", () => {
    const t = receiptText({ ...base, deliveryMethod: "Retirada" }, DEFAULT_RECEIPT_SETTINGS);
    expect(t).not.toContain("Local de entrega");
  });

  it("configuração vazia usa o nome da loja e a observação padrão", () => {
    expect(normalizeReceiptSettings(null)).toEqual(DEFAULT_RECEIPT_SETTINGS);
    expect(receiptCode(12)).toBe("000012");
  });
});

describe("recibo com desconto", () => {
  it("sem desconto mostra só o total", () => {
    const t = receiptText(base, DEFAULT_RECEIPT_SETTINGS);
    expect(t).toContain("Total: R$ 120,00");
    expect(t).not.toContain("Desconto");
    expect(t).not.toContain("Subtotal");
  });
  it("com desconto mostra só o total pago, sem linha de desconto nem assinaturas", () => {
    const d = { ...base, discount: 20, total: 100 };
    const t = receiptText(d, DEFAULT_RECEIPT_SETTINGS);
    expect(t).toContain("Total: R$ 100,00");
    for (const word of ["Desconto", "Subtotal", "Assinatura", "R$ 120,00", "R$ 20,00"]) expect(t).not.toContain(word);
    expect(receiptItems(d).reduce((s, i) => s + i.total, 0)).toBeCloseTo(100, 2);
    for (const word of ["custo", "margem", "lucro"]) expect(t.toLowerCase()).not.toContain(word);
  });
});

describe("parcelamento no recibo", () => {
  it("à vista mostra a data combinada e, depois de recebido, a data do pagamento", () => {
    const pending = receiptText({ ...base, payments: [{ number: 1, amount: 120, dueDate: "2026-12-20", paidAt: "" }] }, DEFAULT_RECEIPT_SETTINGS);
    expect(pending).toContain("Parcelamento: À vista");
    expect(pending).toContain("Data de pagamento: 20/12/2026");
    const paid = receiptText({ ...base, payments: [{ number: 1, amount: 120, dueDate: "2026-12-20", paidAt: "2026-12-08" }] }, DEFAULT_RECEIPT_SETTINGS);
    expect(paid).toContain("Pago em 08/12/2026");
  });

  it("parcelado lista cada parcela com valor e data", () => {
    const t = receiptText({ ...base, payments: [
      { number: 1, amount: 60, dueDate: "2026-12-20", paidAt: "2026-12-20" },
      { number: 2, amount: 60, dueDate: "2027-01-20", paidAt: "" },
    ] }, DEFAULT_RECEIPT_SETTINGS);
    expect(t).toContain("Parcelamento: 2x");
    expect(t).toContain("1ª parcela: R$ 60,00 - paga em 20/12/2026");
    expect(t).toContain("2ª parcela: R$ 60,00 - vence em 20/01/2027");
  });

  it("venda sem parcelas registradas não mostra parcelamento", () => {
    expect(receiptText(base, DEFAULT_RECEIPT_SETTINGS)).not.toContain("Parcelamento");
  });
});
