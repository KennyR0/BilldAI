import { describe, expect, it } from "vitest";
import { parseLocaleNumber, roundMoney } from "../src/lib/number";

describe("locale numbers", () => {
  it.each([
    ["10.043,00", 10043],
    ["10,043.00", 10043],
    ["1,281", 1281],
    ["0,90", 0.9],
    ["$ 1.076,93", 1076.93]
  ])("parses %s", (input, expected) => {
    expect(parseLocaleNumber(input)).toBe(expected);
  });

  it("rounds invoice arithmetic to cents", () => {
    expect(roundMoney(0.1 + 0.2)).toBe(0.3);
  });
});
