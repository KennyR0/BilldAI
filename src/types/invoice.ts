export type DocumentStatus =
  | "idle"
  | "rendering"
  | "recognizing"
  | "review"
  | "ready"
  | "error"
  | "cancelled";

export type IssueSeverity = "info" | "warning" | "error";

export interface RegionRef {
  page: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ExtractedField<T> {
  value: T;
  confidence: number;
  region?: RegionRef;
  reviewed?: boolean;
}

export interface InvoiceHeader {
  invoiceNumber: ExtractedField<string>;
  date: ExtractedField<string>;
  supplier: ExtractedField<string>;
  ruc: ExtractedField<string>;
  customer: ExtractedField<string>;
  subtotal: ExtractedField<number>;
  tax: ExtractedField<number>;
  total: ExtractedField<number>;
  totalUnits: ExtractedField<number>;
}

export interface InvoiceItem {
  id: string;
  row: number;
  code: ExtractedField<string>;
  description: ExtractedField<string>;
  quantity: ExtractedField<number>;
  unitPrice: ExtractedField<number>;
  amount: ExtractedField<number>;
  page: number;
  reviewed?: boolean;
}

export interface ValidationIssue {
  id: string;
  severity: IssueSeverity;
  code:
    | "missing-field"
    | "invalid-ruc"
    | "invalid-date"
    | "duplicate-invoice"
    | "row-arithmetic"
    | "items-total"
    | "invoice-total"
    | "missing-row"
    | "low-confidence";
  message: string;
  field?: keyof InvoiceHeader;
  itemId?: string;
  expected?: number | string;
  actual?: number | string;
  difference?: number;
  reviewed?: boolean;
}

export interface OCRWord {
  text: string;
  confidence: number;
  page: number;
  lineId?: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OCRPage {
  page: number;
  width: number;
  height: number;
  text: string;
  words: OCRWord[];
  previewUrl: string;
  thumbnail?: Blob;
}

export interface InvoiceDocument {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  createdAt: string;
  updatedAt: string;
  status: DocumentStatus;
  progress: number;
  pages: OCRPage[];
  header: InvoiceHeader;
  items: InvoiceItem[];
  issues: ValidationIssue[];
  error?: string;
}

export interface StoredInvoiceDocument
  extends Omit<InvoiceDocument, "pages"> {
  pages: Array<Omit<OCRPage, "previewUrl">>;
}

export interface ProcessingOptions {
  grayscale: boolean;
  highContrast: boolean;
  binarize: boolean;
  perspectiveCorrection: boolean;
  scale: number;
}

export const DEFAULT_PROCESSING_OPTIONS: ProcessingOptions = {
  grayscale: true,
  highContrast: true,
  binarize: false,
  perspectiveCorrection: false,
  scale: 2
};

export const FILE_LIMITS = {
  maxFiles: 10,
  maxBytes: 25 * 1024 * 1024,
  maxPdfPages: 20,
  acceptedMimeTypes: [
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp"
  ]
} as const;
