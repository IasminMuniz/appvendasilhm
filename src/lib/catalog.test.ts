import { describe, expect, it } from "vitest";
import { isLegacySku, modelStock, supplierCosts, variationName, weightedAverageCost } from "./catalog";
import { buildSku } from "./clothing";

describe("custo médio ponderado", () => {
  it("pondera pela quantidade de cada compra", () => {
    // 3 peças a R$ 60 + 1 peça a R$ 80 → (180 + 80) / 4 = 65
    expect(weightedAverageCost([{ quantity: 3, total: 180 }, { quantity: 1, total: 80 }])).toBe(65);
  });
  it("sem compra não há custo médio", () => {
    expect(weightedAverageCost([])).toBeNull();
  });
});

describe("custo por fornecedor", () => {
  const rows = supplierCosts([
    { supplier: "PML Fashion", quantity: 2, total: 146, date: "2026-11-21" },
    { supplier: "Jean Modas JSJ", quantity: 1, total: 70, date: "2026-11-25" },
    { supplier: "PML Fashion", quantity: 2, total: 150, date: "2026-12-01" },
  ]);
  it("marca o fornecedor que saiu mais barato", () => {
    expect(rows.map((r) => [r.supplier, r.average, r.cheapest])).toEqual([
      ["Jean Modas JSJ", 70, true],
      ["PML Fashion", 74, false],
    ]);
  });
  it("mostra a última compra de cada fornecedor", () => {
    expect(rows[1]).toMatchObject({ quantity: 4, lastUnit: 75, lastDate: "2026-12-01" });
  });
  it("com um fornecedor só não destaca o mais barato", () => {
    expect(supplierCosts([{ supplier: "PML Fashion", quantity: 1, total: 73, date: "2026-11-21" }])[0]?.cheapest).toBe(false);
  });
});

describe("SKU sem fornecedor", () => {
  it("o SKU novo não leva o código do fornecedor", () => {
    expect(buildSku({ style: "Longo", color: "Verde", pattern: "Estampado", model_number: 2, size: "M" })).toBe("VE-LG-VD-E02-M");
  });
  it("o SKU antigo é reconhecido e preservado", () => {
    expect(isLegacySku("VE-F06-LG-VD-E01-M")).toBe(true);
    expect(isLegacySku("VE-LG-VD-E02-M")).toBe(false);
  });
});

describe("modelo e variações", () => {
  it("soma o estoque das variações", () => {
    expect(modelStock([{ stock: 1 }, { stock: 0 }, { stock: 1 }])).toBe(2);
  });
  it("coloca a cor antes do código do modelo", () => {
    expect(variationName("Vestido Longo Bordado VL07", "Verde")).toBe("Vestido Longo Bordado Verde VL07");
    expect(variationName("Sapato Boneca Preto SP10", "Preto")).toBe("Sapato Boneca Preto SP10");
    expect(variationName("Saia Jeans", "Azul")).toBe("Saia Jeans Azul");
  });
});
