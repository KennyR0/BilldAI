import { describe, expect, it } from "vitest";
import { parsePlainTextFixture } from "../src/lib/parser";
import { validateInvoice } from "../src/lib/validation";

function buildComercialKaiFixture(): string {
  const rows = Array.from({ length: 140 }, (_, index) => {
    const row = index + 1;
    if (row === 140) {
      return "140 P29 Producto-final 30 42.8667 1,286.00";
    }
    return `${row} KAI-${row} Producto-${row} 9 7.0000 63.00`;
  });

  return [
    "COMERCIAL KAI",
    "N° NOTA: XS7686",
    "Cliente: Mario (Manta)",
    "Fecha de venta: 2026-06-02 15:11",
    ...rows,
    "Total unidades: 1,281",
    "Subtotal: 10,043.00",
    "IVA: 0.00",
    "Importe total: 10,043.00"
  ].join("\n");
}

describe("invoice parser", () => {
  it("reconstructs the 140-row acceptance fixture", () => {
    const parsed = parsePlainTextFixture(buildComercialKaiFixture());
    expect(parsed.header.invoiceNumber.value).toBe("XS7686");
    expect(parsed.header.customer.value).toBe("Mario (Manta)");
    expect(parsed.header.date.value).toBe("02/06/2026");
    expect(parsed.header.totalUnits.value).toBe(1281);
    expect(parsed.header.total.value).toBe(10043);
    expect(parsed.items).toHaveLength(140);
    expect(parsed.items.at(-1)?.row).toBe(140);
  });

  it("does not silently accept missing rows", () => {
    const parsed = parsePlainTextFixture(
      buildComercialKaiFixture().replace(
        "72 KAI-72 Producto-72 9 7.0000 63.00\n",
        ""
      )
    );
    const issues = validateInvoice(parsed.header, parsed.items);
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "missing-row", expected: 72 })
      ])
    );
  });
});
