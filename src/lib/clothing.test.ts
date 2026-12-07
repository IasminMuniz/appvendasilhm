import { describe, expect, it } from "vitest";
import { buildSku, calcMargin, productStyles, stylesFor } from "./clothing";

describe("buildSku", () => {
  it("usa MA para Macacão preto liso tamanho G", () => {
    expect(buildSku({ supplier: "PML Fashion", style: "Macacão", color: "Preto", pattern: "Liso", model_number: 1, size: "G" })).toBe("VE-F01-MA-PT-L01-G");
  });
  it("usa AR para Areia em um SKU separado", () => {
    expect(buildSku({ supplier: "PML Fashion", style: "Macacão", color: "Areia", pattern: "Liso", model_number: 1, size: "G" })).toBe("VE-F01-MA-AR-L01-G");
  });
  it("monta o exemplo VE-F01-CM-BR-B01-U", () => {
    expect(buildSku({ supplier: "PML Fashion", style: "Camadas/Babados", color: "Branco", pattern: "Bordado", model_number: 1, size: "Único" })).toBe("VE-F01-CM-BR-B01-U");
  });
  it("usa tamanho numérico como está", () => {
    expect(buildSku({ supplier: "PML Fashion", style: "Midi", color: "Preto", pattern: "Liso", model_number: 12, size: "38" })).toBe("VE-F01-MD-PT-L12-38");
  });
  it("retorna null se faltar campo", () => {
    expect(buildSku({ supplier: "PML Fashion", style: "Midi", color: "Preto", pattern: "Liso", size: "M" })).toBeNull();
  });
});

describe("calcMargin", () => {
  it("calcula margem sobre o preço", () => {
    expect(calcMargin(200, 80)).toBe(60);
  });
  it("preço zero dá margem zero", () => {
    expect(calcMargin(0, 50)).toBe(0);
  });
});

describe("tipos e estilos de calçado", () => {
  const suppliers = [{ value: "Peça Própria (Seminovo)", code: "F05" }];
  const shoe = { supplier: "Peça Própria (Seminovo)", color: "Preto", pattern: "Liso", model_number: 1, size: "37" };

  it("Sapato mostra só opções de calçado; os outros tipos, as de roupa", () => {
    expect(stylesFor("Sapato").map((s) => s.value)).toEqual([
      "Salto grosso", "Salto fino", "Meia pata", "Plataforma", "Anabela", "Rasteira", "Sapatilha",
      "Boneca", "Scarpin", "Tênis", "Pedraria", "Fivela", "Tira no peito do pé",
    ]);
    const dress = stylesFor("Vestido").map((s) => s.value);
    expect(dress).toContain("Midi");
    expect(dress).not.toContain("Salto fino");
    expect(dress).not.toContain("Sapato boneca");
  });

  it("códigos de estilo não se repetem entre roupas e calçados", () => {
    const codes = [...stylesFor("Vestido"), ...stylesFor("Sapato")].map((s) => s.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("o SKU do sapato usa a primeira opção escolhida", () => {
    const styles = productStyles({ product_type: "Sapato", style: "Boneca", style_extras: ["Salto grosso"] });
    expect(styles).toEqual(["Boneca", "Salto grosso"]);
    expect(buildSku({ ...shoe, style: styles[0] }, suppliers)).toBe("VE-F05-SB-PT-L01-37");
    expect(buildSku({ ...shoe, style: "Salto grosso" }, suppliers)).toBe("VE-F05-SG-PT-L01-37");
  });

  it("o estilo antigo Sapato boneca mantém o mesmo SKU", () => {
    expect(buildSku({ ...shoe, style: "Sapato boneca" }, suppliers)).toBe("VE-F05-SB-PT-L01-37");
    expect(productStyles({ product_type: "Sapato", style: "Sapato boneca" })).toEqual(["Boneca"]);
  });

  it("outros tipos têm um único estilo", () => {
    expect(productStyles({ product_type: "Vestido", style: "Midi", style_extras: ["Longo"] })).toEqual(["Midi"]);
  });
});
