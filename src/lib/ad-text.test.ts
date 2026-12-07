import { describe, expect, it } from "vitest";
import { buildAdText } from "./ad-text";

const dress = {
  name: "Vestido Longo Vermelho VL15",
  product_type: "Vestido",
  material: "Viscose",
  style: "Longo",
  color: "Vermelho",
  pattern: "Liso",
  size: "Único",
  condition: "novo",
};

describe("buildAdText", () => {
  it("venda informal: modelo completo com Metrô e Pix", () => {
    expect(buildAdText(dress, "informal")).toBe(
      [
        "Vestido Longo Vermelho VL15",
        "",
        "♻️ Peça nova em ótimo estado, nunca usado, sem defeitos.",
        "",
        "👗 Características:",
        "• Viscose",
        "• Cor vermelho",
        "• Liso",
        "• Longo",
        "📏 Tamanho: Único",
        "",
        "🚇 Entrega no Metrô:",
        "• Linha 3-Vermelha: Belém ou Tatuapé.",
        "📅 Data e horário combinados previamente",
        "",
        "💳 Pagamento: Pix (Não aceito dinheiro).",
      ].join("\n"),
    );
  });

  it("venda em plataforma: termina no tamanho, sem Metrô, envio ou pagamento", () => {
    const t = buildAdText(dress, "plataforma");
    expect(t.split("\n").at(-1)).toBe("📏 Tamanho: Único");
    for (const word of ["Metrô", "Pagamento", "Pix", "Frete", "Envio", "Correios", "prazo"])
      expect(t.toLowerCase()).not.toContain(word.toLowerCase());
  });

  it("nenhum tipo cita transportadora, envio para o Brasil ou medidas", () => {
    for (const kind of ["informal", "plataforma"] as const) {
      const t = buildAdText(dress, kind).toLowerCase();
      for (const word of ["correios", "transportadora", "jadlog", "todo o brasil", "medidas", "veste do"])
        expect(t).not.toContain(word);
    }
  });

  it("usa a frase de seminovo", () => {
    expect(buildAdText({ name: "Saia", condition: "seminovo" }, "plataforma")).toContain(
      "♻️ Peça seminova em ótimo estado, com poucos sinais de uso.",
    );
  });

  it("só mostra os tópicos preenchidos", () => {
    const t = buildAdText({ name: "Saia", color: "Preto", size: "M" }, "plataforma");
    expect(t).toBe(
      ["Saia", "", "♻️ Peça nova em ótimo estado, nunca usado, sem defeitos.", "", "👗 Características:", "• Cor preto", "📏 Tamanho: M"].join("\n"),
    );
  });

  it("sapato: cada estilo escolhido vira um tópico, na ordem", () => {
    const t = buildAdText(
      { name: "Sapato", product_type: "Sapato", style: "Boneca", style_extras: ["Salto grosso", "Fivela"], size: "37" },
      "plataforma",
    );
    expect(t).toContain("• Boneca\n• Salto grosso\n• Fivela\n📏 Tamanho: 37");
  });

  it("as estações vêm da configuração", () => {
    const t = buildAdText(dress, "informal", { metroStations: "Linha 1-Azul: Santana\nLinha 3-Vermelha: Belém" });
    expect(t).toContain("🚇 Entrega no Metrô:\n• Linha 1-Azul: Santana\n• Linha 3-Vermelha: Belém\n📅");
    expect(t).not.toContain("Tatuapé");
  });
});
