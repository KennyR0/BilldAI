export function sanitizeRuc(value: string): string {
  return value.replace(/\D/g, "").slice(0, 13);
}

export function isValidEcuadorianRuc(value: string): boolean {
  const ruc = sanitizeRuc(value);
  if (ruc.length !== 13 || ruc.endsWith("000") || /^(\d)\1+$/.test(ruc)) {
    return false;
  }

  const province = Number(ruc.slice(0, 2));
  if (province < 1 || province > 24) return false;

  const third = Number(ruc[2]);
  if (third < 6) {
    const coefficients = [2, 1, 2, 1, 2, 1, 2, 1, 2];
    const sum = coefficients.reduce((total, coefficient, index) => {
      const product = Number(ruc[index]) * coefficient;
      return total + (product > 9 ? product - 9 : product);
    }, 0);
    const verifier = (10 - (sum % 10)) % 10;
    return verifier === Number(ruc[9]);
  }

  if (third === 6) {
    const coefficients = [3, 2, 7, 6, 5, 4, 3, 2];
    const sum = coefficients.reduce(
      (total, coefficient, index) =>
        total + Number(ruc[index]) * coefficient,
      0
    );
    const verifier = 11 - (sum % 11);
    return (verifier === 11 ? 0 : verifier) === Number(ruc[8]);
  }

  if (third === 9) {
    const coefficients = [4, 3, 2, 7, 6, 5, 4, 3, 2];
    const sum = coefficients.reduce(
      (total, coefficient, index) =>
        total + Number(ruc[index]) * coefficient,
      0
    );
    const verifier = 11 - (sum % 11);
    return (verifier === 11 ? 0 : verifier) === Number(ruc[9]);
  }

  return false;
}

export function normalizeDate(value: string): string {
  const match = value.match(
    /\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b|\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/
  );
  if (!match) return "";

  const year = Number(match[1] ?? match[6]);
  const month = Number(match[2] ?? match[5]);
  const day = Number(match[3] ?? match[4]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return "";
  }
  return `${String(day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
}

export function dateToExcelDate(value: string): Date | string {
  const normalized = normalizeDate(value);
  if (!normalized) return value;
  const [day, month, year] = normalized.split("/").map(Number);
  return new Date(year, month - 1, day);
}
