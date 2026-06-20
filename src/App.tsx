import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, SlidersHorizontal, X } from "lucide-react";
import { AppHeader } from "./components/AppHeader";
import { DocumentViewer } from "./components/DocumentViewer";
import { HistoryView } from "./components/HistoryView";
import { InvoiceEditor } from "./components/InvoiceEditor";
import { ProcessingOverlay } from "./components/ProcessingOverlay";
import { UploadPanel } from "./components/UploadPanel";
import { createInvoiceDocument } from "./lib/document";
import { downloadInvoiceWorkbook } from "./lib/excel";
import { validateFiles } from "./lib/fileValidation";
import { processInvoiceFile, terminateOcrWorker } from "./lib/ocr";
import { saveDocument } from "./lib/storage";
import { validateInvoice } from "./lib/validation";
import {
  DEFAULT_PROCESSING_OPTIONS,
  type InvoiceDocument,
  type InvoiceHeader,
  type ProcessingOptions,
  type RegionRef,
  type StoredInvoiceDocument
} from "./types/invoice";

function restoreStoredDocument(stored: StoredInvoiceDocument): InvoiceDocument {
  return {
    ...stored,
    pages: stored.pages.map((page) => ({
      ...page,
      previewUrl: page.thumbnail ? URL.createObjectURL(page.thumbnail) : ""
    }))
  };
}

export default function App() {
  const [view, setView] = useState<"process" | "history">("process");
  const [current, setCurrent] = useState<InvoiceDocument>();
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [selectedPage, setSelectedPage] = useState(1);
  const [selectedRegion, setSelectedRegion] = useState<RegionRef>();
  const [selectedItemId, setSelectedItemId] = useState<string>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [options, setOptions] = useState<ProcessingOptions>(
    DEFAULT_PROCESSING_OPTIONS
  );
  const [toast, setToast] = useState<string>();
  const abortRef = useRef<AbortController | undefined>(undefined);
  const fileRef = useRef<File | undefined>(undefined);

  useEffect(() => {
    const onUpdate = () =>
      setToast("Hay una nueva versión disponible. Recarga cuando termines.");
    window.addEventListener("billedai:update-ready", onUpdate);
    return () => window.removeEventListener("billedai:update-ready", onUpdate);
  }, []);

  useEffect(() => {
    return () => {
      current?.pages.forEach((page) => {
        if (page.previewUrl.startsWith("blob:")) {
          URL.revokeObjectURL(page.previewUrl);
        }
      });
    };
  }, [current?.id]);

  const startProcessing = useCallback(
    async (file: File) => {
      fileRef.current = file;
      const document = createInvoiceDocument(file);
      setCurrent(document);
      setSelectedPage(1);
      setSelectedRegion(undefined);
      setSelectedItemId(undefined);
      abortRef.current = new AbortController();
      await processInvoiceFile(document, file, options, {
        signal: abortRef.current.signal,
        onUpdate: setCurrent
      });
    },
    [options]
  );

  const handleFiles = useCallback(
    (files: File[]) => {
      const errors = validateFiles(files);
      setFileErrors(errors);
      if (errors.length || !files.length) return;
      void startProcessing(files[0]);
    },
    [startProcessing]
  );

  const updateDocument = useCallback(
    (updater: (document: InvoiceDocument) => InvoiceDocument) => {
      setCurrent((document) => {
        if (!document) return document;
        const next = updater(document);
        return {
          ...next,
          issues: validateInvoice(next.header, next.items),
          updatedAt: new Date().toISOString()
        };
      });
    },
    []
  );

  const handleHeaderChange = useCallback(
    (field: keyof InvoiceHeader, value: string | number) => {
      updateDocument((document) => ({
        ...document,
        header: {
          ...document.header,
          [field]: {
            ...document.header[field],
            value,
            confidence: 100,
            reviewed: true
          }
        } as InvoiceHeader
      }));
    },
    [updateDocument]
  );

  const handleItemChange = useCallback(
    (
      itemId: string,
      field: "code" | "description" | "quantity" | "unitPrice" | "amount",
      value: string | number
    ) => {
      updateDocument((document) => ({
        ...document,
        items: document.items.map((item) =>
          item.id === itemId
            ? {
                ...item,
                [field]: {
                  ...item[field],
                  value,
                  confidence: 100,
                  reviewed: true
                }
              }
            : item
        )
      }));
    },
    [updateDocument]
  );

  const handleSelectRegion = useCallback(
    (region?: RegionRef, itemId?: string) => {
      setSelectedRegion(region);
      setSelectedItemId(itemId);
      if (region) setSelectedPage(region.page);
    },
    []
  );

  const isProcessing =
    current?.status === "rendering" || current?.status === "recognizing";
  const hasResult =
    current && (current.status === "review" || current.status === "ready");

  const settingEntries = useMemo(
    () =>
      [
        ["grayscale", "Escala de grises"],
        ["highContrast", "Mejorar contraste"],
        ["binarize", "Blanco y negro"],
        ["perspectiveCorrection", "Corrección avanzada"]
      ] as const,
    []
  );

  return (
    <div className="app-shell">
      <AppHeader
        view={view}
        onViewChange={setView}
        onSettings={() => setSettingsOpen(true)}
      />

      {view === "history" ? (
        <HistoryView
          onOpen={(stored) => {
            setCurrent(restoreStoredDocument(stored));
            setSelectedPage(1);
            setView("process");
          }}
        />
      ) : isProcessing && current ? (
        <ProcessingOverlay
          document={current}
          onCancel={() => {
            abortRef.current?.abort();
            void terminateOcrWorker();
          }}
        />
      ) : hasResult ? (
        <main className="workspace">
          <DocumentViewer
            pages={current.pages}
            selectedPage={selectedPage}
            selectedRegion={selectedRegion}
            onPageChange={setSelectedPage}
          />
          <InvoiceEditor
            document={current}
            selectedItemId={selectedItemId}
            onSelectRegion={handleSelectRegion}
            onHeaderChange={handleHeaderChange}
            onItemChange={handleItemChange}
            onDownload={() => {
              setToast("Preparando el libro Excel…");
              void downloadInvoiceWorkbook(current)
                .then(() => setToast("Excel generado correctamente."))
                .catch((error: unknown) =>
                  setToast(
                    error instanceof Error
                      ? `No se pudo generar el Excel: ${error.message}`
                      : "No se pudo generar el Excel."
                  )
                );
            }}
            onSave={() => {
              void saveDocument(current).then(() =>
                setToast("Conversión guardada en este navegador.")
              );
            }}
            onReload={() => {
              if (fileRef.current) void startProcessing(fileRef.current);
              else {
                setCurrent(undefined);
                setFileErrors([]);
              }
            }}
          />
        </main>
      ) : (
        <UploadPanel onFiles={handleFiles} errors={fileErrors} />
      )}

      {current?.status === "error" && (
        <div className="global-error" role="alert">
          <strong>No pudimos procesar el archivo.</strong>
          <span>{current.error}</span>
          <button type="button" onClick={() => setCurrent(undefined)}>
            Intentar con otro archivo
          </button>
        </div>
      )}

      {settingsOpen && (
        <div
          className="dialog-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.currentTarget === event.target) setSettingsOpen(false);
          }}
        >
          <section
            className="settings-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
          >
            <div className="dialog-heading">
              <div>
                <SlidersHorizontal size={20} />
                <h2 id="settings-title">Preparación de imagen</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Cerrar ajustes"
              >
                <X size={20} />
              </button>
            </div>
            <p>
              Estos ajustes se aplican en tu dispositivo antes de ejecutar el
              OCR.
            </p>
            <div className="setting-list">
              {settingEntries.map(([key, label]) => (
                <label key={key}>
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={options[key]}
                    onChange={(event) =>
                      setOptions((currentOptions) => ({
                        ...currentOptions,
                        [key]: event.target.checked
                      }))
                    }
                  />
                </label>
              ))}
              <label>
                <span>Resolución OCR</span>
                <select
                  value={options.scale}
                  onChange={(event) =>
                    setOptions((currentOptions) => ({
                      ...currentOptions,
                      scale: Number(event.target.value)
                    }))
                  }
                >
                  <option value={1.5}>Rápida</option>
                  <option value={2}>Equilibrada</option>
                  <option value={2.5}>Alta precisión</option>
                </select>
              </label>
            </div>
            <button
              className="primary-button"
              type="button"
              onClick={() => setSettingsOpen(false)}
            >
              <Check size={17} />
              Guardar ajustes
            </button>
          </section>
        </div>
      )}

      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(undefined)}
            aria-label="Cerrar mensaje"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
