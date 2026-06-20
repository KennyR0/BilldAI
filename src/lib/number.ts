export function parseLocaleNumber(input: string | number | undefined): number {
  if (typeof input === "number") return Number.isFinite(input) ? input : 0;
  if (!input) return 0;

  const cleaned = input
    .replace(/[^\d,.-]/g, "")
    .replace(/(?!^)-/g, "")
    .trim();

  if (!cleaned) return 0;

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  const decimalIndex = Math.max(lastComma, lastDot);

  if (decimalIndex === -1) return Number(cleaned) || 0;

  const decimalDigits = cleaned.length - decimalIndex - 1;
  if (decimalDigits === 3 && (cleaned.match(/[,.]/g)?.length ?? 0) === 1) {
    return Number(cleaned.replace(/[,.]/g, "")) || 0;
  }

  const integer = cleaned.slice(0, decimalIndex).replace(/[,.]/g, "");
  const decimals = cleaned.slice(decimalIndex + 1).replace(/[,.]/g, "");
  return Number(`${integer}.${decimals}`) || 0;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatMoney(value: number): string {
  return new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD"
  }).format(value);
}

export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[|]/g, "I")
    .replace(/[‐‑–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

export function average(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
