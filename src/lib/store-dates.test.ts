import { describe, expect, it } from "vitest";
import { formatStoreDate, formatStoreDateTime, storeToday } from "./store-dates";

describe("datas dos cadastros da loja", () => {
  it("usa o dia da loja e não o próximo dia em UTC no cadastro", () => {
    expect(storeToday(new Date("2026-12-04T01:44:00Z"))).toBe("2026-12-03");
    expect(formatStoreDate("2026-12-04T01:44:00Z")).toBe("03/12/2026");
  });
  it("preserva a data de compra ou vencimento sem recuar um dia", () => {
    expect(formatStoreDate("2026-12-04")).toBe("04/12/2026");
  });
  it("mostra a hora real do registro no horário da loja", () => {
    expect(formatStoreDateTime("2026-12-04T01:44:00Z")).toContain("22:44:00");
    expect(formatStoreDateTime("2026-12-04T01:44:00Z")).toContain("03/12/2026");
  });
  it("não inventa uma data quando o registro não possui data válida", () => {
    expect(formatStoreDate(null)).toBe("—");
    expect(formatStoreDate("invalid")).toBe("—");
    expect(formatStoreDateTime(null)).toBe("—");
  });
});