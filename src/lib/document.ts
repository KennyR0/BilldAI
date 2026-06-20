import type {
  ExtractedField,
  InvoiceDocument,
  InvoiceHeader
} from "../types/invoice";

function field<T>(value: T): ExtractedField<T> {
  return { value, confidence: 0 };
}

export function emptyHeader(): InvoiceHeader {
  return {
    invoiceNumber: field(""),
    date: field(""),
    supplier: field(""),
    ruc: field(""),
    customer: field(""),
    subtotal: field(0),
    tax: field(0),
    total: field(0),
    totalUnits: field(0)
  };
}

export function createInvoiceDocument(file: File): InvoiceDocument {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    fileName: file.name,
    fileType: file.type,
    fileSize: file.size,
    createdAt: now,
    updatedAt: now,
    status: "idle",
    progress: 0,
    pages: [],
    header: emptyHeader(),
    items: [],
    issues: []
  };
}
