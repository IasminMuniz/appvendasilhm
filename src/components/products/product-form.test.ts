import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/store.functions", () => ({
  getNextModelNumber: vi.fn(),
  listSuppliers: vi.fn(),
}));

import { emptyProduct, newProductFormValues, productToFormValues } from "./product-form";

describe("fornecedor nos cadastros de produtos", () => {
  it("começa em branco nos novos produtos e nas cópias, preservando o produto original", () => {
    expect(emptyProduct.supplier).toBe("");
    expect(newProductFormValues().supplier).toBe("");
    const original = { ...emptyProduct, supplier: "PML Fashion", model_number: 2 };
    expect(newProductFormValues(original).supplier).toBe("");
    expect(original.supplier).toBe("PML Fashion");
    expect(productToFormValues(original).supplier).toBe("PML Fashion");
  });
});