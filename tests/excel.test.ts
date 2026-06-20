import { describe, expect, it } from "vitest";
import { buildInvoiceWorkbook } from "../src/lib/excel";
import { parsePlainTextFixture } from "../src/lib/parser";
import { validateInvoice } from "../src/lib/validation";
import type { InvoiceDocument } from "../src/types/invoice";

function buildDocument(): InvoiceDocument {
  const rows = Array.from(
    { length: 140 },
    (_, index) =>
      `${index + 1} KAI-${index + 1} Producto-${index + 1} 1 1.00 1.00`
  );
  const parsed = parsePlainTextFixture(
    [
      "COMERCIAL KAI",
      "NOTA XS7686",
      "Fecha 2026-06-02",
      ...rows,
      "Subtotal 140.00",
      "IVA 0.00",
      "Total 140.00"
    ].join("\n")
  );
  return {
    id: "fixture",
    fileName: "facturas-junio.pdf",
    fileType: "application/pdf",
    fileSize: 100,
    createdAt: "2026-06-19T00:00:00.000Z",
    updatedAt: "2026-06-19T00:00:00.000Z",
    status: "ready",
    progress: 100,
    pages: [],
    header: parsed.header,
    items: parsed.items,
    issues: validateInvoice(parsed.header, parsed.items)
  };
}

describe("Excel export", () => {
  it("creates the four required sheets and keeps 140 product rows", async () => {
    const workbook = await buildInvoiceWorkbook(buildDocument());
    expect(workbook.worksheets.map((sheet) => sheet.name)).toEqual([
      "Resumen",
      "Facturas",
      "Productos",
      "Revisiones"
    ]);
    const products = workbook.getWorksheet("Productos");
    expect(products?.rowCount).toBe(141);
    expect(products?.getTable("ProductosTable")).toBeTruthy();
    expect(products?.getCell("D2").numFmt).toBe("@");
  });
});
