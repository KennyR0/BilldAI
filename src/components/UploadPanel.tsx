import { FileImage, FileText, ShieldCheck, UploadCloud } from "lucide-react";
import { useRef, useState } from "react";

interface UploadPanelProps {
  onFiles: (files: File[]) => void;
  errors: string[];
}

export function UploadPanel({ onFiles, errors }: UploadPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const submitFiles = (list: FileList | null) => {
    if (!list?.length) return;
    onFiles(Array.from(list));
  };

  return (
    <main className="welcome-shell">
      <section className="welcome-copy">
        <p className="section-number">01 / NUEVA CONVERSIÓN</p>
        <h1>De factura fotografiada a Excel, sin entregar tus datos.</h1>
        <p>
          BilledAI lee facturas ecuatorianas directamente en este navegador.
          Revisa lo dudoso y descarga un libro contable listo para trabajar.
        </p>
        <div className="privacy-proof">
          <ShieldCheck size={22} aria-hidden="true" />
          <div>
            <strong>Privado por diseño</strong>
            <span>No hay servidor, cuenta ni API externa.</span>
          </div>
        </div>
      </section>

      <section
        className={dragging ? "upload-surface dragging" : "upload-surface"}
        onDragEnter={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          submitFiles(event.dataTransfer.files);
        }}
      >
        <div className="upload-mark">
          <UploadCloud size={30} aria-hidden="true" />
        </div>
        <h2>Arrastra tus facturas aquí</h2>
        <p>PDF, JPG, PNG o WebP · hasta 10 archivos · 25 MB cada uno</p>
        <button
          className="primary-button"
          type="button"
          onClick={() => inputRef.current?.click()}
        >
          Seleccionar archivos
        </button>
        <input
          ref={inputRef}
          className="visually-hidden"
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
          onChange={(event) => submitFiles(event.target.files)}
        />
        <div className="format-row" aria-hidden="true">
          <span>
            <FileText size={18} /> PDF multipágina
          </span>
          <span>
            <FileImage size={18} /> Fotos y escaneos
          </span>
        </div>
        {errors.length > 0 && (
          <div className="error-list" role="alert">
            {errors.map((error) => (
              <p key={error}>{error}</p>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
