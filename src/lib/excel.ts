import type {
  InvoiceDocument,
  ValidationIssue
} from "../types/invoice";
import { dateToExcelDate } from "./ecuador";
import { roundMoney } from "./number";

const COLORS = {
  forest: "0F5B45",
  forestLight: "E8F2EE",
  ink: "1D2925",
  paper: "F8F6F0",
  amber: "B8610B",
  amberLight: "FFF3E5",
  redLight: "FDECEC",
  white: "FFFFFF",
  border: "D9DDD9"
};

function issueForItem(
  issues: ValidationIssue[],
  itemId: string
): ValidationIssue | undefined {
  return issues.find((issue) => issue.itemId === itemId && !issue.reviewed);
}

export async function buildInvoiceWorkbook(document: InvoiceDocument) {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "BilledAI";
  workbook.created = new Date(document.createdAt);
  workbook.modified = new Date();
  workbook.calcProperties.fullCalcOnLoad = true;

  const summary = workbook.addWorksheet("Resumen", {
    views: [{ showGridLines: false }]
  });
  summary.mergeCells("A1:F2");
  summary.getCell("A1").value = "BilledAI · Resumen de conversión";
  summary.getCell("A1").font = {
    name: "Georgia",
    size: 20,
    bold: true,
    color: { argb: COLORS.white }
  };
  summary.getCell("A1").alignment = { vertical: "middle" };
  summary.getCell("A1").fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: COLORS.forest }
  };
  summary.columns = [
    { width: 24 },
    { width: 24 },
    { width: 24 },
    { width: 24 },
    { width: 24 },
    { width: 24 }
  ];
  const summaryRows = [
    ["Archivo", document.fileName],
    ["Factura / nota", document.header.invoiceNumber.value],
    ["Fecha", dateToExcelDate(document.header.date.value)],
    ["Proveedor", document.header.supplier.value],
    ["RUC", document.header.ruc.value],
    ["Cliente", document.header.customer.value],
    ["Productos detectados", document.items.length],
    ["Advertencias pendientes", document.issues.filter((issue) => !issue.reviewed).length]
  ];
  summary.addRows([[], ...summaryRows]);
  summary.getColumn(1).font = { bold: true, color: { argb: COLORS.ink } };
  summary.getColumn(2).alignment = { horizontal: "left" };
  summary.getCell("B5").numFmt = "dd/mm/yyyy";
  summary.getCell("B7").numFmt = "@";

  summary.getCell("D4").value = "Subtotal";
  summary.getCell("E4").value = document.header.subtotal.value;
  summary.getCell("D5").value = "IVA";
  summary.getCell("E5").value = document.header.tax.value;
  summary.getCell("D6").value = "Total documento";
  summary.getCell("E6").value = document.header.total.value;
  summary.getCell("D7").value = "Total calculado";
  summary.getCell("E7").value = {
    formula: `SUM(Productos!H2:H${Math.max(2, document.items.length + 1)})`
  };
  summary.getCell("D8").value = "Diferencia";
  summary.getCell("E8").value = { formula: "ROUND(E7-E6,2)" };
  summary.getCell("D9").value = "Estado";
  summary.getCell("E9").value = {
    formula: 'IF(ABS(E8)<=0.02,"COINCIDE","REVISAR")'
  };
  for (let rowNumber = 4; rowNumber <= 9; rowNumber += 1) {
    summary.getCell(`D${rowNumber}`).font = { bold: true };
    summary.getCell(`E${rowNumber}`).numFmt =
      '$#,##0.00;[Red]($#,##0.00);-';
  }
  summary.getCell("E9").numFmt = "@";

  const invoices = workbook.addWorksheet("Facturas", {
    views: [{ state: "frozen", ySplit: 1, showGridLines: false }]
  });
  invoices.columns = [
    { header: "Archivo", key: "file", width: 28 },
    { header: "Factura", key: "number", width: 22 },
    { header: "Fecha", key: "date", width: 14 },
    { header: "Proveedor", key: "supplier", width: 32 },
    { header: "RUC", key: "ruc", width: 18 },
    { header: "Cliente", key: "customer", width: 28 },
    { header: "Subtotal", key: "subtotal", width: 16 },
    { header: "IVA", key: "tax", width: 14 },
    { header: "Total", key: "total", width: 16 }
  ];
  invoices.addRow({
    file: document.fileName,
    number: document.header.invoiceNumber.value,
    date: dateToExcelDate(document.header.date.value),
    supplier: document.header.supplier.value,
    ruc: document.header.ruc.value,
    customer: document.header.customer.value,
    subtotal: document.header.subtotal.value,
    tax: document.header.tax.value,
    total: document.header.total.value
  });
  invoices.addTable({
    name: "FacturasTable",
    ref: "A1",
    headerRow: true,
    style: { theme: "TableStyleMedium4", showRowStripes: true },
    columns: invoices.columns.map((column) => ({ name: String(column.header) })),
    rows: [
      [
        document.fileName,
        document.header.invoiceNumber.value,
        dateToExcelDate(document.header.date.value),
        document.header.supplier.value,
        document.header.ruc.value,
        document.header.customer.value,
        document.header.subtotal.value,
        document.header.tax.value,
        document.header.total.value
      ]
    ]
  });
  invoices.getColumn("C").numFmt = "dd/mm/yyyy";
  invoices.getColumn("E").numFmt = "@";
  ["G", "H", "I"].forEach((column) => {
    invoices.getColumn(column).numFmt = '$#,##0.00;[Red]($#,##0.00);-';
  });

  const products = workbook.addWorksheet("Productos", {
    views: [{ state: "frozen", ySplit: 1, showGridLines: false }]
  });
  products.columns = [
    { header: "Factura", key: "invoice", width: 22 },
    { header: "Fila", key: "row", width: 10 },
    { header: "Página", key: "page", width: 10 },
    { header: "Código", key: "code", width: 20 },
    { header: "Descripción", key: "description", width: 42 },
    { header: "Cantidad", key: "quantity", width: 14 },
    { header: "Precio unitario", key: "unitPrice", width: 18 },
    { header: "Importe", key: "amount", width: 16 },
    { header: "Confianza", key: "confidence", width: 14 },
    { header: "Estado", key: "status", width: 18 }
  ];
  const productRows = document.items.map((item) => [
    document.header.invoiceNumber.value,
    item.row,
    item.page,
    item.code.value,
    item.description.value,
    item.quantity.value,
    item.unitPrice.value,
    item.amount.value,
    Math.min(
      item.code.confidence,
      item.quantity.confidence,
      item.unitPrice.confidence,
      item.amount.confidence
    ) / 100,
    issueForItem(document.issues, item.id) ? "REVISAR" : "CORRECTO"
  ]);
  products.addTable({
    name: "ProductosTable",
    ref: "A1",
    headerRow: true,
    style: { theme: "TableStyleMedium4", showRowStripes: true },
    columns: products.columns.map((column) => ({ name: String(column.header) })),
    rows: productRows
  });
  products.getColumn("D").numFmt = "@";
  products.getColumn("F").numFmt = "#,##0.####";
  products.getColumn("G").numFmt = '$#,##0.0000;[Red]($#,##0.0000);-';
  products.getColumn("H").numFmt = '$#,##0.00;[Red]($#,##0.00);-';
  products.getColumn("I").numFmt = "0%";

  const reviews = workbook.addWorksheet("Revisiones", {
    views: [{ state: "frozen", ySplit: 1, showGridLines: false }]
  });
  reviews.columns = [
    { header: "Severidad", key: "severity", width: 14 },
    { header: "Código", key: "code", width: 22 },
    { header: "Mensaje", key: "message", width: 52 },
    { header: "Campo / fila", key: "location", width: 22 },
    { header: "Esperado", key: "expected", width: 18 },
    { header: "Detectado", key: "actual", width: 18 },
    { header: "Diferencia", key: "difference", width: 16 },
    { header: "Revisado", key: "reviewed", width: 14 }
  ];
  const reviewRows = document.issues.map((issue) => [
    issue.severity.toUpperCase(),
    issue.code,
    issue.message,
    issue.field ??
      document.items.find((item) => item.id === issue.itemId)?.row ??
      "",
    issue.expected ?? "",
    issue.actual ?? "",
    issue.difference ?? "",
    issue.reviewed ? "SÍ" : "NO"
  ]);
  reviews.addTable({
    name: "RevisionesTable",
    ref: "A1",
    headerRow: true,
    style: { theme: "TableStyleMedium4", showRowStripes: true },
    columns: reviews.columns.map((column) => ({ name: String(column.header) })),
    rows: reviewRows.length
      ? reviewRows
      : [["INFO", "sin-incidencias", "No se detectaron incidencias.", "", "", "", "", "SÍ"]]
  });

  for (const sheet of [invoices, products, reviews]) {
    sheet.getRow(1).height = 26;
    sheet.getRow(1).font = { bold: true, color: { argb: COLORS.white } };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: COLORS.forest }
    };
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1) {
        row.alignment = { vertical: "middle", wrapText: false };
        row.border = {
          bottom: { style: "hair", color: { argb: COLORS.border } }
        };
      }
    });
  }

  products.eachRow((row, rowNumber) => {
    if (rowNumber > 1 && row.getCell(10).value === "REVISAR") {
      row.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: COLORS.amberLight }
      };
      row.font = { color: { argb: COLORS.amber } };
    }
  });
  reviews.eachRow((row, rowNumber) => {
    if (rowNumber > 1 && row.getCell(1).value === "ERROR") {
      row.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: COLORS.redLight }
      };
    }
  });

  return workbook;
}

export async function downloadInvoiceWorkbook(
  invoice: InvoiceDocument
): Promise<void> {
  const workbook = await buildInvoiceWorkbook(invoice);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  const safeNumber =
    invoice.header.invoiceNumber.value.replace(/[^\w-]+/g, "-") || "factura";
  link.href = url;
  link.download = `BilledAI-${safeNumber}.xlsx`;
  link.hidden = true;
  window.document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function calculatedItemsTotal(document: InvoiceDocument): number {
  return roundMoney(
    document.items.reduce((sum, item) => sum + item.amount.value, 0)
  );
}
