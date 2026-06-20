import { describe, expect, it } from "vitest";
import { isValidEcuadorianRuc, normalizeDate } from "../src/lib/ecuador";

describe("Ecuadorian fields", () => {
  it("normalizes both ISO and Ecuadorian dates", () => {
    expect(normalizeDate("2026-06-02")).toBe("02/06/2026");
    expect(normalizeDate("02/06/2026")).toBe("02/06/2026");
    expect(normalizeDate("31/02/2026")).toBe("");
  });

  it("rejects structurally invalid RUC values", () => {
    expect(isValidEcuadorianRuc("123")).toBe(false);
    expect(isValidEcuadorianRuc("9999999999999")).toBe(false);
  });
});
