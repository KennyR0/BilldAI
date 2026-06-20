import {
  createWorker,
  OEM,
  PSM,
  type Worker
} from "tesseract.js";
import * as pdfjs from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { preprocessCanvas, canvasToThumbnail } from "./preprocess";
import { parseInvoicePages } from "./parser";
import { validateInvoice } from "./validation";
import { FILE_LIMITS } from "../types/invoice";
import type {
  InvoiceDocument,
  OCRPage,
  OCRWord,
  ProcessingOptions
} from "../types/invoice";

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;

export interface ProcessingCallbacks {
  onUpdate: (document: InvoiceDocument) => void;
  signal?: AbortSignal;
}

interface TesseractBBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface TesseractWord {
  text: string;
  confidence?: number;
  conf?: number;
  bbox?: TesseractBBox;
  lineId?: string;
}

let activeWorker: Worker | null = null;

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException("Proceso cancelado", "AbortError");
}

function flattenTesseractWords(
  value: unknown,
  words: TesseractWord[],
  path = "root"
): void {
  if (!value || typeof value !== "object") return;
  const candidate = value as Record<string, unknown>;
  if (Array.isArray(candidate.words)) {
    for (const word of candidate.words) {
      if (!word || typeof word !== "object") continue;
      const typedWord = word as Record<string, unknown>;
      if (
        typeof typedWord.text === "string" &&
        typedWord.bbox &&
        typeof typedWord.bbox === "object"
      ) {
        words.push({
          ...(typedWord as unknown as TesseractWord),
          lineId: path
        });
      }
    }
    return;
  }
  for (const childKey of ["blocks", "paragraphs", "lines"]) {
    const children = candidate[childKey];
    if (Array.isArray(children)) {
      children.forEach((child, index) =>
        flattenTesseractWords(child, words, `${path}-${childKey}-${index}`)
      );
    }
  }
}

function wordsFromTsv(tsv: string): TesseractWord[] {
  const rows = tsv.split(/\r?\n/).slice(1);
  const words: TesseractWord[] = [];
  for (const row of rows) {
    const cells = row.split("\t");
    if (cells.length < 12 || Number(cells[0]) !== 5 || !cells[11]?.trim()) {
      continue;
    }
    const left = Number(cells[6]);
    const top = Number(cells[7]);
    const width = Number(cells[8]);
    const height = Number(cells[9]);
    words.push({
      text: cells[11].trim(),
      confidence: Number(cells[10]),
      lineId: `${cells[2]}-${cells[3]}-${cells[4]}`,
      bbox: {
        x0: left,
        y0: top,
        x1: left + width,
        y1: top + height
      }
    });
  }
  return words;
}

function mapWords(
  data: Record<string, unknown>,
  page: number,
  width: number,
  height: number
): OCRWord[] {
  const rawWords: TesseractWord[] = [];
  flattenTesseractWords(data.blocks, rawWords);
  if (!rawWords.length && typeof data.tsv === "string") {
    rawWords.push(...wordsFromTsv(data.tsv));
  }

  return rawWords
    .filter((word) => word.text.trim() && word.bbox)
    .map((word, index) => ({
      text: word.text.trim(),
      confidence: word.confidence ?? word.conf ?? 0,
      page,
      lineId: word.lineId ?? `${page}-word-${index}`,
      x0: (word.bbox!.x0 / width) * 100,
      y0: (word.bbox!.y0 / height) * 100,
      x1: (word.bbox!.x1 / width) * 100,
      y1: (word.bbox!.y1 / height) * 100
    }));
}

async function getWorker(
  onProgress: (progress: number) => void
): Promise<Worker> {
  if (activeWorker) return activeWorker;
  activeWorker = await createWorker("spa", OEM.LSTM_ONLY, {
    workerPath: "/tesseract/worker.min.js",
    corePath: "/tesseract-core",
    langPath: "/tessdata",
    gzip: true,
    logger: (message) => {
      if (typeof message.progress === "number") onProgress(message.progress);
    }
  });
  await activeWorker.setParameters({
    tessedit_pageseg_mode: PSM.SPARSE_TEXT,
    preserve_interword_spaces: "1",
    user_defined_dpi: "300"
  });
  return activeWorker;
}

async function renderPdfPages(
  file: File,
  options: ProcessingOptions,
  signal?: AbortSignal
): Promise<Array<{ canvas: HTMLCanvasElement; page: number }>> {
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  if (pdf.numPages > FILE_LIMITS.maxPdfPages) {
    throw new Error(
      `El PDF tiene ${pdf.numPages} páginas; el límite es ${FILE_LIMITS.maxPdfPages}.`
    );
  }

  const canvases: Array<{ canvas: HTMLCanvasElement; page: number }> = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    throwIfAborted(signal);
    const page = await pdf.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1.6 });
    const raw = document.createElement("canvas");
    raw.width = Math.round(viewport.width);
    raw.height = Math.round(viewport.height);
    const context = raw.getContext("2d");
    if (!context) throw new Error("No se pudo renderizar el PDF.");
    await page.render({ canvas: raw, canvasContext: context, viewport } as never)
      .promise;
    const prepared = await preprocessCanvas(
      raw,
      raw.width,
      raw.height,
      options
    );
    canvases.push({ canvas: prepared.canvas, page: pageNumber });
    page.cleanup();
  }
  return canvases;
}

async function renderImage(
  file: File,
  options: ProcessingOptions
): Promise<Array<{ canvas: HTMLCanvasElement; page: number }>> {
  const bitmap = await createImageBitmap(file);
  const prepared = await preprocessCanvas(
    bitmap,
    bitmap.width,
    bitmap.height,
    options
  );
  bitmap.close();
  return [{ canvas: prepared.canvas, page: 1 }];
}

export async function processInvoiceFile(
  initial: InvoiceDocument,
  file: File,
  options: ProcessingOptions,
  callbacks: ProcessingCallbacks
): Promise<InvoiceDocument> {
  let current: InvoiceDocument = {
    ...initial,
    status: "rendering",
    progress: 2
  };
  callbacks.onUpdate(current);

  try {
    const rendered =
      file.type === "application/pdf"
        ? await renderPdfPages(file, options, callbacks.signal)
        : await renderImage(file, options);
    throwIfAborted(callbacks.signal);

    const worker = await getWorker(() => undefined);
    const pages: OCRPage[] = [];
    for (let index = 0; index < rendered.length; index += 1) {
      throwIfAborted(callbacks.signal);
      const { canvas, page } = rendered[index];
      current = {
        ...current,
        status: "recognizing",
        progress: Math.round(10 + (index / rendered.length) * 78)
      };
      callbacks.onUpdate(current);

      const result = await worker.recognize(
        canvas,
        {},
        { blocks: true, text: true, tsv: true }
      );
      const data = result.data as unknown as Record<string, unknown>;
      const thumbnail = await canvasToThumbnail(canvas);
      const previewBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.88)
      );
      if (!previewBlob) throw new Error("No se pudo preparar la vista previa.");
      pages.push({
        page,
        width: canvas.width,
        height: canvas.height,
        text: typeof data.text === "string" ? data.text : "",
        words: mapWords(data, page, canvas.width, canvas.height),
        previewUrl: URL.createObjectURL(previewBlob),
        thumbnail: thumbnail ?? undefined
      });
    }

    const parsed = parseInvoicePages(pages);
    const issues = validateInvoice(parsed.header, parsed.items);
    current = {
      ...current,
      pages,
      header: parsed.header,
      items: parsed.items,
      issues,
      progress: 100,
      status: issues.some((issue) => issue.severity === "error")
        ? "review"
        : "ready",
      updatedAt: new Date().toISOString()
    };
    callbacks.onUpdate(current);
    return current;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      current = { ...current, status: "cancelled", progress: 0 };
    } else {
      current = {
        ...current,
        status: "error",
        error:
          error instanceof Error
            ? error.message
            : "No se pudo procesar el documento."
      };
    }
    callbacks.onUpdate(current);
    return current;
  }
}

export async function terminateOcrWorker(): Promise<void> {
  if (activeWorker) {
    await activeWorker.terminate();
    activeWorker = null;
  }
}
