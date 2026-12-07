import { describe, expect, it } from "vitest";
import { matchesRecordSearch, recordSearchFields } from "./search";

describe("pesquisa geral das listagens", () => {
  it("localiza um produto pelo fornecedor", () => {
    const fields = recordSearchFields({ name: "Vestido Midi", supplier: "PML Fashion" });
    expect(matchesRecordSearch(fields, "pml")).toBe(true);
    expect(matchesRecordSearch(fields, "fornecedor inexistente")).toBe(false);
  });

  it("localiza clientes e registros relacionados pelo endereço completo ou parcial", () => {
    const customer = { name: "Iasmin", address: "Rua das Flores, 123", city: "São Paulo" };
    expect(matchesRecordSearch(recordSearchFields(customer), "flores 123")).toBe(true);
    expect(matchesRecordSearch(recordSearchFields({ customers: customer }), "sao paulo")).toBe(true);
  });

  it("combina várias palavras encontradas em campos diferentes, sem exigir acentos", () => {
    const fields = recordSearchFields({ name: "Vestido Longo", color: "Verde", size: "Único" });
    expect(matchesRecordSearch(fields, "vestido unico verde")).toBe(true);
    expect(matchesRecordSearch(fields, "vestido unico rosa")).toBe(false);
  });

  it("localiza documentos e códigos com ou sem formatação", () => {
    const fields = recordSearchFields({ document: "12.345.678/0001-90", sku: "VE-F01-MA-PT-L01-G" });
    expect(matchesRecordSearch(fields, "12345678000190")).toBe(true);
    expect(matchesRecordSearch(fields, "ve f01 ma")).toBe(true);
  });

  it("pesquisa observações, números, valores booleanos e status com separadores", () => {
    const fields = recordSearchFields({ notes: "Entregar na estação", amount: 75, active: true, status: "aguardando_aprovacao" });
    expect(matchesRecordSearch(fields, "estacao")).toBe(true);
    expect(matchesRecordSearch(fields, "75")).toBe(true);
    expect(matchesRecordSearch(fields, "true")).toBe(true);
    expect(matchesRecordSearch(fields, "aguardando aprovação")).toBe(true);
  });
});
