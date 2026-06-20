import { isValidEcuadorianRuc, normalizeDate } from "./ecuador";
import { roundMoney } from "./number";
import type {
  InvoiceHeader,
  InvoiceItem,
  ValidationIssue
} from "../types/invoice";

const MONEY_TOLERANCE = 0.02;

export function validateInvoice(
  header: InvoiceHeader,
  items: InvoiceItem[]
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const requiredTextFields: Array<
    keyof Pick<
      InvoiceHeader,
      "invoiceNumber" | "date" | "supplier" | "ruc"
    >
  > = ["invoiceNumber", "date", "supplier", "ruc"];

  for (const field of requiredTextFields) {
    if (!header[field].value) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        code: "missing-field",
        field,
        message: `Falta confirmar ${field}.`
      });
    }
  }

  if (header.ruc.value && !isValidEcuadorianRuc(header.ruc.value)) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "warning",
      code: "invalid-ruc",
      field: "ruc",
      message: "El RUC no supera la validación ecuatoriana.",
      actual: header.ruc.value
    });
  }

  if (header.date.value && !normalizeDate(header.date.value)) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      code: "invalid-date",
      field: "date",
      message: "La fecha no es válida.",
      actual: header.date.value
    });
  }

  for (const item of items) {
    const isPlaceholder =
      !item.code.value &&
      !item.description.value &&
      item.quantity.value === 0 &&
      item.unitPrice.value === 0 &&
      item.amount.value === 0;
    if (isPlaceholder) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        code: "missing-row",
        itemId: item.id,
        message: `No se pudo leer la fila ${item.row}; requiere ingreso manual.`,
        expected: item.row
      });
      continue;
    }

    const expected = roundMoney(item.quantity.value * item.unitPrice.value);
    const difference = roundMoney(item.amount.value - expected);
    if (Math.abs(difference) > MONEY_TOLERANCE) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        code: "row-arithmetic",
        itemId: item.id,
        message: `La fila ${item.row} no coincide con cantidad × precio.`,
        expected,
        actual: item.amount.value,
        difference
      });
    }

    const confidence = Math.min(
      item.code.confidence,
      item.quantity.confidence,
      item.unitPrice.confidence,
      item.amount.confidence
    );
    if (confidence < 80) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "warning",
        code: "low-confidence",
        itemId: item.id,
        message: `La fila ${item.row} tiene una confianza de lectura baja.`,
        actual: confidence
      });
    }
  }

  const rows = new Set(items.map((item) => item.row));
  const highest = Math.max(0, ...rows);
  for (let row = 1; row <= highest; row += 1) {
    if (!rows.has(row)) {
      issues.push({
        id: crypto.randomUUID(),
        severity: "error",
        code: "missing-row",
        message: `No se detectó la fila ${row}.`,
        expected: row
      });
    }
  }

  const itemsTotal = roundMoney(
    items.reduce((sum, item) => sum + item.amount.value, 0)
  );
  if (
    header.subtotal.value > 0 &&
    Math.abs(itemsTotal - header.subtotal.value) > MONEY_TOLERANCE
  ) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      code: "items-total",
      message: "La suma de productos no coincide con el subtotal.",
      expected: header.subtotal.value,
      actual: itemsTotal,
      difference: roundMoney(itemsTotal - header.subtotal.value)
    });
  }

  const calculatedTotal = roundMoney(
    header.subtotal.value + header.tax.value
  );
  if (
    header.total.value > 0 &&
    Math.abs(calculatedTotal - header.total.value) > MONEY_TOLERANCE
  ) {
    issues.push({
      id: crypto.randomUUID(),
      severity: "error",
      code: "invoice-total",
      message: "Subtotal + IVA no coincide con el total.",
      expected: header.total.value,
      actual: calculatedTotal,
      difference: roundMoney(calculatedTotal - header.total.value)
    });
  }

  return issues;
}
