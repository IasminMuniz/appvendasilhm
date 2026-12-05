import { describe, expect, it } from "vitest";
import { matchesCodeSearch, productCodeFields, productModelCodes } from "./code-catalog";

describe("consulta de códigos", () => {
  const dress = { id: "dress", name: "Vestido Midi Floral CJ90", sku: "VE-F01-MD-PT-E01-U", style: "Midi", color: "Preto", model_number: 1 };
  it("encontra vestido pelo nome", () => {
    expect(matchesCodeSearch(productCodeFields(dress), "vestido")).toBe(true);
    expect(matchesCodeSearch(productCodeFields(dress), "macacão")).toBe(false);
  });
  it("encontra midi pelo estilo e mostra seu código MD", () => {
    expect(matchesCodeSearch(productCodeFields(dress), "midi")).toBe(true);
    expect(matchesCodeSearch(["MD", "Midi"], "midi")).toBe(true);
  });
  it("pesquisa código de modelo e SKU sem confundir Modelo nº", () => {
    expect(productModelCodes(dress)).toEqual(["CJ90"]);
    expect(matchesCodeSearch(productCodeFields(dress), "cj90")).toBe(true);
    expect(matchesCodeSearch(productCodeFields(dress), "VE-F01-MD")).toBe(true);
    expect(productModelCodes({ ...dress, name: "Vestido Midi" })).toEqual([]);
  });
  it("inclui códigos explícitos das observações mesmo sem SKU", () => {
    expect(productModelCodes({ id: "p", name: "Vestido", description: "Modelo MC27. Com bojo" })).toEqual(["MC27"]);
  });
  it("combina palavras e ignora acentos", () => {
    expect(matchesCodeSearch(["MA", "Macacão", "Preto"], "macacao preto")).toBe(true);
    expect(matchesCodeSearch(["MA", "Macacão", "Areia"], "macacao preto")).toBe(false);
  });
});