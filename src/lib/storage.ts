import Dexie, { type EntityTable } from "dexie";
import type {
  InvoiceDocument,
  StoredInvoiceDocument
} from "../types/invoice";

class BilledDatabase extends Dexie {
  documents!: EntityTable<StoredInvoiceDocument, "id">;

  constructor() {
    super("billedai");
    this.version(1).stores({
      documents: "id, createdAt, updatedAt, status, fileName"
    });
  }
}

export const billedDb = new BilledDatabase();

export function toStoredDocument(
  document: InvoiceDocument
): StoredInvoiceDocument {
  return {
    ...document,
    updatedAt: new Date().toISOString(),
    pages: document.pages.map(({ previewUrl: _previewUrl, ...page }) => page)
  };
}

export async function saveDocument(document: InvoiceDocument): Promise<void> {
  await billedDb.documents.put(toStoredDocument(document));
}

export async function deleteDocument(id: string): Promise<void> {
  await billedDb.documents.delete(id);
}

export async function clearLocalData(): Promise<void> {
  await billedDb.documents.clear();
}
