import { LoaderCircle, X } from "lucide-react";
import type { InvoiceDocument } from "../types/invoice";

interface ProcessingOverlayProps {
  document: InvoiceDocument;
  onCancel: () => void;
}

export function ProcessingOverlay({
  document,
  onCancel
}: ProcessingOverlayProps) {
  const label =
    document.status === "rendering"
      ? "Preparando páginas"
      : "Leyendo factura en este navegador";

  return (
    <main className="processing-shell" aria-live="polite">
      <section className="processing-card">
        <LoaderCircle className="spin" size={38} aria-hidden="true" />
        <p className="section-number">PROCESAMIENTO PRIVADO</p>
        <h1>{label}</h1>
        <p>{document.fileName}</p>
        <div
          className="progress-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={document.progress}
        >
          <span style={{ width: `${document.progress}%` }} />
        </div>
        <strong>{document.progress}%</strong>
        <p className="processing-note">
          El primer uso puede tardar mientras se prepara el modelo OCR español.
        </p>
        <button className="secondary-button" type="button" onClick={onCancel}>
          <X size={17} />
          Cancelar
        </button>
      </section>
    </main>
  );
}
