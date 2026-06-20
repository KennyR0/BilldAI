import { FILE_LIMITS } from "../types/invoice";

export function validateFiles(files: File[]): string[] {
  const errors: string[] = [];
  if (files.length > FILE_LIMITS.maxFiles) {
    errors.push(`Solo se permiten ${FILE_LIMITS.maxFiles} archivos por lote.`);
  }

  for (const file of files) {
    if (
      !FILE_LIMITS.acceptedMimeTypes.includes(
        file.type as (typeof FILE_LIMITS.acceptedMimeTypes)[number]
      )
    ) {
      errors.push(`${file.name}: formato no permitido.`);
    }
    if (file.size > FILE_LIMITS.maxBytes) {
      errors.push(`${file.name}: supera el límite de 25 MB.`);
    }
  }
  return errors;
}
