import { describe, expect, it } from "vitest";
import { calcPlatformPrice, normalizePlatformFees, normalizePlatformPrices, platformFee } from "./platform-prices";

const row = (p: Partial<Parameters<typeof calcPlatformPrice>[0]>) => ({
  platform: "Pessoal", price: 0, fee: null, ads: 0, freight: 0, other: 0, ...p,
});

describe("platformFee", () => {
  it("Shopee usa a tabela por faixa de preço", () => expect(platformFee("Shopee", 150)).toBe(41));
  it("Mercado Livre Clássico: 14% + 6,00 abaixo de 79", () => expect(platformFee("Mercado Livre Clássico", 50)).toBe(13));
  it("Mercado Livre Clássico: só 14% a partir de 79", () => expect(platformFee("Mercado Livre Clássico", 100)).toBe(14));
  it("Mercado Livre Premium: 19%", () => expect(platformFee("Mercado Livre Premium", 100)).toBe(19));
  it("Mercado Livre Grátis não tem taxa", () => expect(platformFee("Mercado Livre Grátis", 50)).toBe(0));
  it("usa as taxas salvas nas configurações", () => {
    const fees = normalizePlatformFees({ mlClassicoPct: 12, mlFixed: 5 });
    expect(fees.mlPremiumPct).toBe(19);
    expect(platformFee("Mercado Livre Clássico", 50, fees)).toBe(11);
  });
  it("Pessoal não tem taxa", () => expect(platformFee("Pessoal", 100)).toBe(0));
});

describe("calcPlatformPrice", () => {
  it("Pessoal sem custos mantém a margem simples (preço − custo)", () => {
    expect(calcPlatformPrice(row({ price: 100, }), 75)).toEqual({ fee: 0, profit: 25, margin: 25 });
  });
  it("desconta taxa, frete e outros custos da plataforma, sem publicidade", () => {
    const r = calcPlatformPrice(row({ platform: "Shopee", price: 150, ads: 5, freight: 10, other: 2 }), 50);
    expect(r).toEqual({ fee: 41, profit: 47, margin: 31.33 });
  });
  it("publicidade antiga não reduz a margem do produto", () => {
    expect(calcPlatformPrice(row({ price: 100, ads: 15 }), 50)).toEqual({ fee: 0, profit: 50, margin: 50 });
  });
  it("parcelamento em outros custos reduz a margem", () => {
    expect(calcPlatformPrice(row({ price: 100, other: 8, otherDescription: "Parcelamento no Mercado Pago" }), 50)).toEqual({ fee: 0, profit: 42, margin: 42 });
  });
  it("a taxa digitada substitui a automática", () => {
    expect(calcPlatformPrice(row({ platform: "Mercado Livre Clássico", price: 100, fee: 19 }), 50).profit).toBe(31);
  });
  it("o mesmo produto tem margem diferente em cada plataforma", () => {
    const ml = calcPlatformPrice(row({ platform: "Mercado Livre Clássico", price: 120 }), 60).margin;
    const pessoal = calcPlatformPrice(row({ price: 100 }), 60).margin;
    expect(ml).toBe(36);
    expect(pessoal).toBe(40);
  });
});

describe("normalizePlatformPrices", () => {
  it("produto antigo vira uma linha Pessoal com o preço atual", () => {
    expect(normalizePlatformPrices([], 139.9)).toEqual([row({ price: 139.9 })]);
  });
  it("preserva a descrição e a publicidade antiga sem reinterpretá-la", () => {
    const saved = row({ price: 120, ads: 5, other: 8, otherDescription: "Parcelamento no Mercado Pago" });
    expect(normalizePlatformPrices([saved], 0)).toEqual([saved]);
  });
  it("mantém as linhas salvas, na ordem", () => {
    const saved = [row({ platform: "Shopee", price: 150 }), row({ price: 120, fee: 3 })];
    expect(normalizePlatformPrices(saved, 0)).toEqual(saved);
  });
});
