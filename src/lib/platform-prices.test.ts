import { describe, expect, it } from "vitest";
import { calcPlatformPrice, normalizePlatformPrices, platformFee } from "./platform-prices";

const row = (p: Partial<Parameters<typeof calcPlatformPrice>[0]>) => ({
  platform: "Pessoal", price: 0, fee: null, ads: 0, freight: 0, other: 0, ...p,
});

describe("platformFee", () => {
  it("Shopee usa a tabela por faixa de preço", () => expect(platformFee("Shopee", 150)).toBe(41));
  it("Mercado Livre: 14% + 6,50 abaixo de 79", () => expect(platformFee("Mercado Livre", 50)).toBe(13.5));
  it("Mercado Livre: só 14% a partir de 79", () => expect(platformFee("Mercado Livre", 100)).toBe(14));
  it("Pessoal não tem taxa", () => expect(platformFee("Pessoal", 100)).toBe(0));
});

describe("calcPlatformPrice", () => {
  it("Pessoal sem custos mantém a margem simples (preço − custo)", () => {
    expect(calcPlatformPrice(row({ price: 100, }), 75)).toEqual({ fee: 0, profit: 25, margin: 25 });
  });
  it("desconta taxa, publicidade, frete e outros da plataforma", () => {
    const r = calcPlatformPrice(row({ platform: "Shopee", price: 150, ads: 5, freight: 10, other: 2 }), 50);
    expect(r).toEqual({ fee: 41, profit: 42, margin: 28 });
  });
  it("a taxa digitada substitui a automática", () => {
    expect(calcPlatformPrice(row({ platform: "Mercado Livre", price: 100, fee: 19 }), 50).profit).toBe(31);
  });
  it("o mesmo produto tem margem diferente em cada plataforma", () => {
    const ml = calcPlatformPrice(row({ platform: "Mercado Livre", price: 120 }), 60).margin;
    const pessoal = calcPlatformPrice(row({ price: 100 }), 60).margin;
    expect(ml).toBe(36);
    expect(pessoal).toBe(40);
  });
});

describe("normalizePlatformPrices", () => {
  it("produto antigo vira uma linha Pessoal com o preço atual", () => {
    expect(normalizePlatformPrices([], 139.9)).toEqual([row({ price: 139.9 })]);
  });
  it("mantém as linhas salvas, na ordem", () => {
    const saved = [row({ platform: "Shopee", price: 150 }), row({ price: 120, fee: 3 })];
    expect(normalizePlatformPrices(saved, 0)).toEqual(saved);
  });
});
