# BilledAI

BilledAI convierte facturas ecuatorianas en libros Excel sin enviar los
documentos a un servidor. PDF.js, Tesseract.js, las validaciones y ExcelJS se
ejecutan en el navegador.

## Funciones del MVP

- PDF, JPG, PNG y WebP; facturas de hasta 20 páginas.
- OCR español local con coordenadas y nivel de confianza.
- Reconstrucción de productos multipágina y detección de filas faltantes.
- Validación de RUC, fechas, totales, IVA y aritmética por producto.
- Revisión visual enlazada con el documento.
- Exportación XLSX con hojas Resumen, Facturas, Productos y Revisiones.
- Historial privado en IndexedDB, sin almacenar el archivo original.
- PWA instalable y despliegue estático compatible con Vercel Hobby.

## Desarrollo

```powershell
corepack pnpm install
corepack pnpm dev
```

La aplicación queda disponible en `http://127.0.0.1:5173`.

## Verificación

```powershell
corepack pnpm test
corepack pnpm build
```

El fixture real entregado para validación se encuentra en
`tests/fixtures/comercial-kai-140-items.pdf` y no se incluye en el despliegue.

## Privacidad y límites

- No hay API, autenticación, analítica ni almacenamiento remoto.
- Los modelos OCR y runtimes WebAssembly se sirven desde el mismo origen.
- El historial se puede borrar por completo desde la interfaz.
- BilledAI no consulta al SRI ni certifica la validez tributaria.
