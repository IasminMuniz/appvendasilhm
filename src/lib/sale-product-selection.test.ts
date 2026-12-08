import { describe, expect, it } from "vitest";
import { selectSaleProduct } from "./sales";

describe("seleção de produto na venda", () => {
  it("preenche o preço atual da variação e preserva quantidade e identidade do item", () => {
    const item = { id: "item-1", product_id: "", quantity: 1, unit_price: 0 };
    const result = selectSaleProduct(item, "produto-1", [
      { id: "produto-1", price: 139.9 },
    ]);

    expect(result).toEqual({
      id: "item-1",
      product_id: "produto-1",
      quantity: 1,
      unit_price: 139.9,
    });
  });

  it("substitui um preço manual somente quando outro produto é escolhido", () => {
    const item = { product_id: "produto-1", quantity: 2, unit_price: 119.9 };
    const result = selectSaleProduct(item, "produto-2", [
      { id: "produto-1", price: 139.9 },
      { id: "produto-2", price: 129.9 },
    ]);

    expect(result.product_id).toBe("produto-2");
    expect(result.unit_price).toBe(129.9);
    expect(result.quantity).toBe(2);
  });
});
