import { normalizeDate, sanitizeRuc } from "./ecuador";
import {
  average,
  normalizeText,
  parseLocaleNumber,
  roundMoney
} from "./number";
import { emptyHeader } from "./document";
import type {
  ExtractedField,
  InvoiceHeader,
  InvoiceItem,
  OCRPage,
  OCRWord,
  RegionRef
} from "../types/invoice";

interface OCRLine {
  page: number;
  text: string;
  words: OCRWord[];
  y: number;
  confidence: number;
}

function regionFromWords(words: OCRWord[]): RegionRef | undefined {
  if (!words.length) return undefined;
  const page = words[0].page;
  const x0 = Math.min(...words.map((word) => word.x0));
  const y0 = Math.min(...words.map((word) => word.y0));
  const x1 = Math.max(...words.map((word) => word.x1));
  const y1 = Math.max(...words.map((word) => word.y1));
  return { page, x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

function groupWordsIntoLines(page: OCRPage): OCRLine[] {
  const identified = new Map<string, OCRWord[]>();
  page.words.forEach((word) => {
    if (!word.lineId) return;
    const current = identified.get(word.lineId) ?? [];
    current.push(word);
    identified.set(word.lineId, current);
  });
  if (identified.size > 0) {
    return [...identified.values()]
      .map((words) => {
        words.sort((a, b) => a.x0 - b.x0);
        return {
          page: page.page,
          text: words.map((word) => word.text).join(" "),
          words,
          y: Math.min(...words.map((word) => word.y0)),
          confidence: average(words.map((word) => word.confidence))
        };
      })
      .filter((line) => line.text.trim())
      .sort((a, b) => a.y - b.y);
  }

  const sorted = [...page.words].sort(
    (a, b) => a.y0 - b.y0 || a.x0 - b.x0
  );
  const lines: OCRWord[][] = [];

  for (const word of sorted) {
    const height = Math.max(8, word.y1 - word.y0);
    const center = (word.y0 + word.y1) / 2;
    const line = lines.find((candidate) => {
      const candidateCenter =
        candidate.reduce((sum, item) => sum + (item.y0 + item.y1) / 2, 0) /
        candidate.length;
      return Math.abs(candidateCenter - center) <= height * 0.45;
    });
    if (line) line.push(word);
    else lines.push([word]);
  }

  return lines
    .map((words) => {
      words.sort((a, b) => a.x0 - b.x0);
      return {
        page: page.page,
        text: words.map((word) => word.text).join(" "),
        words,
        y: Math.min(...words.map((word) => word.y0)),
        confidence: average(words.map((word) => word.confidence))
      };
    })
    .filter((line) => line.text.trim())
    .sort((a, b) => a.y - b.y);
}

function extracted<T>(
  value: T,
  line?: OCRLine,
  confidenceOverride?: number
): ExtractedField<T> {
  return {
    value,
    confidence: Math.round(confidenceOverride ?? line?.confidence ?? 0),
    region: line ? regionFromWords(line.words) : undefined
  };
}

function findLine(
  lines: OCRLine[],
  patterns: RegExp[]
): OCRLine | undefined {
  return lines.find((line) => {
    const text = normalizeText(line.text);
    return patterns.some((pattern) => pattern.test(text));
  });
}

function valueAfterLabel(line: OCRLine | undefined, labels: RegExp): string {
  if (!line) return "";
  return normalizeText(line.text).replace(labels, "").replace(/^[:\s-]+/, "").trim();
}

function valueToRight(lines: OCRLine[], labelLine?: OCRLine): string {
  if (!labelLine?.words.length) return "";
  const labelRight = Math.max(...labelLine.words.map((word) => word.x1));
  const labelCenter =
    labelLine.words.reduce((sum, word) => sum + centerY(word), 0) /
    labelLine.words.length;
  return lines
    .filter(
      (line) =>
        line !== labelLine &&
        line.page === labelLine.page &&
        Math.abs(line.y - labelCenter) < 2.2 &&
        Math.min(...line.words.map((word) => word.x0)) > labelRight
    )
    .sort(
      (a, b) =>
        Math.min(...a.words.map((word) => word.x0)) -
        Math.min(...b.words.map((word) => word.x0))
    )
    .map((line) => line.text)
    .join(" ")
    .trim();
}

function parseHeader(lines: OCRLine[]): InvoiceHeader {
  const header = emptyHeader();
  const allText = normalizeText(lines.map((line) => line.text).join("\n"));
  const compactNumbers = allText.replace(/(\d)([.,])\s+(?=\d)/g, "$1$2");

  const invoiceLine = findLine(lines, [
    /\bN[°.O]*\s*(NOTA|FACTURA)\b/i,
    /\b(FACTURA|NOTA DE VENTA)\b/i
  ]);
  const invoiceMatch =
    allText.match(/\b(?:NOTA|FACTURA)\s*(?:DE\s*VENTA)?\s*(?:N[°.O]*)?[:\s-]*([A-Z0-9-]{5,})/i) ??
    allText.match(/\b(XS\d{3,}|[0-9]{3}-[0-9]{3}-[0-9]{6,})\b/i);
  header.invoiceNumber = extracted(
    invoiceMatch?.[1] ?? "",
    invoiceLine,
    invoiceLine?.confidence
  );

  const dateLine = findLine(lines, [/\bFECHA\b/i, /\bFECHA DE VENTA\b/i]);
  const dateMatch =
    dateLine?.text.match(/20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]20\d{2}/) ??
    allText.match(/20\d{2}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]20\d{2}/);
  header.date = extracted(normalizeDate(dateMatch?.[0] ?? ""), dateLine);

  const customerLine = findLine(lines, [/\bCLIENTE\b/i, /\bRAZON SOCIAL\b/i]);
  const customerMatch = allText.match(
    /\bCLIENTE[:\s]+([A-ZÁÉÍÓÚÑa-záéíóúñ() ]{3,40}?)(?=\s+(?:TELEFONO|FECHA|RUC|DIRECCION|N[°.O]|$))/i
  );
  header.customer = extracted(
    customerMatch?.[1]?.trim() ||
      valueToRight(lines, customerLine) ||
      valueAfterLabel(customerLine, /^(CLIENTE|RAZON SOCIAL)/i),
    customerLine
  );

  const rucLine = findLine(lines, [/\bR\.?U\.?C\.?\b/i]);
  const rucMatch =
    rucLine?.text.match(/\b\d{13}\b/) ?? allText.match(/\b\d{13}\b/);
  header.ruc = extracted(sanitizeRuc(rucMatch?.[0] ?? ""), rucLine);

  const supplierLine =
    lines.find((line) =>
      /\b(S\.?A\.?|CIA\.?|LTDA\.?|COMERCIAL|IMPORTADORA|DISTRIBUIDORA)\b/i.test(
        line.text
      )
    ) ?? lines.find((line) => /^[A-ZÁÉÍÓÚÑ\s]{5,}$/.test(line.text.trim()));
  const supplierMatch = allText.match(
    /\b(COMERCIAL|IMPORTADORA|DISTRIBUIDORA)\s+[A-Z0-9!.-]{2,}(?:\s+(?:S\.?A\.?|CIA\.?|LTDA\.?))?/i
  );
  header.supplier = extracted(
    supplierMatch?.[0] ??
      (supplierLine ? normalizeText(supplierLine.text) : ""),
    supplierLine
  );

  const totalLine = [...lines]
    .reverse()
    .find((line) => /\b(IMPORTE\s+TOTAL|TOTAL GENERAL|TOTAL)\b/i.test(line.text));
  const subtotalLine = findLine(lines, [/\bSUBTOTAL\b/i]);
  const taxLine = findLine(lines, [/\b(IVA|I\.V\.A\.)\b/i]);
  const unitsLine = findLine(lines, [/\bTOTAL\s+(UNIDADES|CANTIDAD)\b/i]);

  const lastNumber = (line?: OCRLine) => {
    const compact = line?.text.replace(/(\d)([.,])\s+(?=\d)/g, "$1$2");
    const matches = compact?.match(/\d[\d.,]*/g);
    return parseLocaleNumber(matches?.at(-1));
  };
  header.subtotal = extracted(lastNumber(subtotalLine), subtotalLine);
  header.tax = extracted(lastNumber(taxLine), taxLine);
  header.total = extracted(lastNumber(totalLine), totalLine);
  header.totalUnits = extracted(lastNumber(unitsLine), unitsLine);

  if (!header.total.value) {
    const moneyCandidates = [
      ...compactNumbers.matchAll(/\b\d{1,3}(?:[.,]\d{3})+[.,]\d{2}\b/g)
    ];
    const finalMoney = moneyCandidates.at(-1)?.[0];
    if (finalMoney) {
      header.total = extracted(parseLocaleNumber(finalMoney), lines.at(-1), 45);
    }
  }
  if (!header.totalUnits.value && header.total.value) {
    const countCandidates = [
      ...compactNumbers.matchAll(/\b\d{1,3}(?:[.,]\d{3})\b/g)
    ]
      .map((match) => parseLocaleNumber(match[0]))
      .filter((value) => value !== header.total.value && value < 100000);
    const units = countCandidates.at(-1);
    if (units) header.totalUnits = extracted(units, lines.at(-1), 40);
  }

  return header;
}

function isMoneyToken(value: string): boolean {
  return /^-?\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,4})$|^-?\d+[.,]\d{1,4}$/.test(
    value.replace(/\$/g, "")
  );
}

function parseItemLine(line: OCRLine): InvoiceItem | undefined {
  const tokens = line.text
    .replace(/[|]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length < 4 || !/^\d{1,3}$/.test(tokens[0])) return undefined;

  const numericIndexes = tokens
    .map((token, index) => (isMoneyToken(token) || /^\d+$/.test(token) ? index : -1))
    .filter((index) => index > 0);
  if (numericIndexes.length < 3) return undefined;

  const amountIndex = numericIndexes.at(-1)!;
  const unitPriceIndex = numericIndexes.at(-2)!;
  const quantityIndex = numericIndexes.at(-3)!;
  if (quantityIndex <= 1) return undefined;

  const row = Number(tokens[0]);
  const middle = tokens.slice(1, quantityIndex);
  const code = middle[0] ?? "";
  const description = middle.slice(1).join(" ");
  const confidence = Math.round(line.confidence);
  const commonRegion = regionFromWords(line.words);
  const baseField = <T>(value: T): ExtractedField<T> => ({
    value,
    confidence,
    region: commonRegion
  });

  return {
    id: crypto.randomUUID(),
    row,
    code: baseField(code),
    description: baseField(description),
    quantity: baseField(parseLocaleNumber(tokens[quantityIndex])),
    unitPrice: baseField(parseLocaleNumber(tokens[unitPriceIndex])),
    amount: baseField(parseLocaleNumber(tokens[amountIndex])),
    page: line.page
  };
}

function mergeContinuation(
  items: InvoiceItem[],
  line: OCRLine
): boolean {
  const previous = items.at(-1);
  if (!previous || /^\s*\d{1,3}\s/.test(line.text)) return false;
  if (/\b(TOTAL|SUBTOTAL|IVA|IMPORTE)\b/i.test(line.text)) return false;

  const text = normalizeText(line.text);
  if (!text || /\d+[.,]\d{2}\s*$/.test(text)) return false;

  previous.description.value = [previous.description.value, text]
    .filter(Boolean)
    .join(" ");
  previous.description.confidence = Math.round(
    average([previous.description.confidence, line.confidence])
  );
  return true;
}

function centerX(word: OCRWord): number {
  return (word.x0 + word.x1) / 2;
}

function centerY(word: OCRWord): number {
  return (word.y0 + word.y1) / 2;
}

function integerWord(word: OCRWord): number | undefined {
  const cleaned = word.text.trim().replace(/[.)]/g, "");
  if (!/^\d{1,3}$/.test(cleaned)) return undefined;
  const value = Number(cleaned);
  return value >= 1 && value <= 200 ? value : undefined;
}

function longestIncreasingAnchors(words: OCRWord[]): OCRWord[] {
  const candidates = words.filter((word) => integerWord(word) !== undefined);
  const bins = new Map<number, OCRWord[]>();
  for (const word of candidates) {
    const bin = Math.round(centerX(word) / 3);
    const current = bins.get(bin) ?? [];
    current.push(word);
    bins.set(bin, current);
  }

  let best: OCRWord[] = [];
  for (const bucket of bins.values()) {
    const sorted = [...bucket].sort((a, b) => centerY(a) - centerY(b));
    const paths: OCRWord[][] = sorted.map((word) => [word]);
    for (let index = 0; index < sorted.length; index += 1) {
      for (let previous = 0; previous < index; previous += 1) {
        const previousValue = integerWord(sorted[previous])!;
        const value = integerWord(sorted[index])!;
        if (
          value > previousValue &&
          value - previousValue <= 12 &&
          centerY(sorted[index]) > centerY(sorted[previous]) &&
          paths[previous].length + 1 > paths[index].length
        ) {
          paths[index] = [...paths[previous], sorted[index]];
        }
      }
    }
    const longest = [...paths].sort((a, b) => b.length - a.length)[0] ?? [];
    if (longest.length > best.length) best = longest;
  }
  return best;
}

function columnText(words: OCRWord[]): string {
  return words
    .sort((a, b) => a.x0 - b.x0)
    .map((word) => word.text)
    .join("")
    .replace(/[^\d,.-]/g, "");
}

function geometricItems(page: OCRPage): InvoiceItem[] {
  const anchors = longestIncreasingAnchors(page.words);
  if (anchors.length < 3) return [];
  const rowHeights = anchors
    .slice(1)
    .map((anchor, index) => centerY(anchor) - centerY(anchors[index]))
    .filter((value) => value > 0);
  const medianHeight =
    [...rowHeights].sort((a, b) => a - b)[
      Math.floor(rowHeights.length / 2)
    ] ??
    2;

  return anchors.flatMap((anchor, index) => {
    const previousY =
      index > 0 ? (centerY(anchors[index - 1]) + centerY(anchor)) / 2 : centerY(anchor) - medianHeight / 2;
    const nextY =
      index < anchors.length - 1
        ? (centerY(anchor) + centerY(anchors[index + 1])) / 2
        : centerY(anchor) + medianHeight / 2;
    const rowWords = page.words
      .filter(
        (word) =>
          centerY(word) >= previousY &&
          centerY(word) < nextY &&
          word !== anchor &&
          centerX(word) > centerX(anchor) &&
          centerX(word) < centerX(anchor) + 52
      )
      .sort((a, b) => a.x0 - b.x0);
    const anchorX = centerX(anchor);

    const groups = {
      code: rowWords.filter((word) => {
        const distance = centerX(word) - anchorX;
        return distance >= 1 && distance < 15.5;
      }),
      quantity: rowWords.filter((word) => {
        const distance = centerX(word) - anchorX;
        return distance >= 15.5 && distance < 25.5;
      }),
      unitPrice: rowWords.filter((word) => {
        const distance = centerX(word) - anchorX;
        return distance >= 25.5 && distance < 36.5;
      }),
      amount: rowWords.filter((word) => {
        const distance = centerX(word) - anchorX;
        return distance >= 36.5 && distance < 52;
      })
    };
    const code = groups.code.map((word) => word.text).join("").trim();
    const quantity = parseLocaleNumber(columnText(groups.quantity));
    const unitPrice = parseLocaleNumber(columnText(groups.unitPrice));
    const amount = parseLocaleNumber(columnText(groups.amount));
    if (!code || (!quantity && !unitPrice && !amount)) return [];
    const rowRegion = regionFromWords([anchor, ...rowWords]);
    const makeField = <T>(value: T, words: OCRWord[]): ExtractedField<T> => ({
      value,
      confidence: Math.round(
        average((words.length ? words : [anchor]).map((word) => word.confidence))
      ),
      region: regionFromWords(words.length ? words : [anchor]) ?? rowRegion
    });
    return [
      {
        id: crypto.randomUUID(),
        row: integerWord(anchor)!,
        code: makeField(code, groups.code),
        description: makeField("", []),
        quantity: makeField(quantity, groups.quantity),
        unitPrice: makeField(unitPrice, groups.unitPrice),
        amount: makeField(amount, groups.amount),
        page: page.page
      }
    ];
  });
}

export function parseInvoicePages(pages: OCRPage[]): {
  header: InvoiceHeader;
  items: InvoiceItem[];
} {
  const lines = pages.flatMap(groupWordsIntoLines);
  const header = parseHeader(lines);
  const lineItems: InvoiceItem[] = [];

  for (const line of lines) {
    const item = parseItemLine(line);
    if (item) {
      lineItems.push(item);
      continue;
    }
    mergeContinuation(lineItems, line);
  }
  const geometryItems = pages.flatMap(geometricItems);
  const items =
    geometryItems.length > lineItems.length ? geometryItems : lineItems;

  const deduplicated = new Map<number, InvoiceItem>();
  for (const item of items) {
    const current = deduplicated.get(item.row);
    if (!current || item.amount.confidence > current.amount.confidence) {
      deduplicated.set(item.row, item);
    }
  }

  const detected = [...deduplicated.values()].sort((a, b) => a.row - b.row);
  const highest = Math.max(0, ...detected.map((item) => item.row));
  const byRow = new Map(detected.map((item) => [item.row, item]));
  const ordered = Array.from({ length: highest }, (_, index) => {
    const row = index + 1;
    const existing = byRow.get(row);
    if (existing) return existing;
    const nearby =
      detected.find((item) => item.row > row) ??
      [...detected].reverse().find((item) => item.row < row);
    const emptyField = <T>(value: T): ExtractedField<T> => ({
      value,
      confidence: 0
    });
    return {
      id: crypto.randomUUID(),
      row,
      code: emptyField(""),
      description: emptyField(""),
      quantity: emptyField(0),
      unitPrice: emptyField(0),
      amount: emptyField(0),
      page: nearby?.page ?? 1
    };
  });
  if (!header.subtotal.value && header.total.value && header.tax.value) {
    header.subtotal.value = roundMoney(header.total.value - header.tax.value);
    header.subtotal.confidence = Math.min(
      header.total.confidence,
      header.tax.confidence
    );
  }

  return { header, items: ordered };
}

export function parsePlainTextFixture(
  text: string,
  page = 1
): { header: InvoiceHeader; items: InvoiceItem[] } {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const words: OCRWord[] = [];
  lines.forEach((line, lineIndex) => {
    let x = 0;
    line.split(/\s+/).forEach((token) => {
      words.push({
        text: token,
        confidence: 96,
        page,
        x0: x,
        y0: lineIndex * 20,
        x1: x + token.length * 8,
        y1: lineIndex * 20 + 14
      });
      x += token.length * 8 + 8;
    });
  });
  return parseInvoicePages([
    {
      page,
      width: 1000,
      height: Math.max(1000, lines.length * 20),
      text,
      words,
      previewUrl: ""
    }
  ]);
}
