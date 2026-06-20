import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderDown,
  RefreshCcw
} from "lucide-react";
import { useMemo, useState } from "react";
import { calculatedItemsTotal } from "../lib/excel";
import { formatMoney, parseLocaleNumber } from "../lib/number";
import type {
  InvoiceDocument,
  InvoiceHeader,
  InvoiceItem,
  RegionRef
} from "../types/invoice";

interface InvoiceEditorProps {
  document: InvoiceDocument;
  selectedItemId?: string;
  onSelectRegion: (region?: RegionRef, itemId?: string) => void;
  onHeaderChange: (
    field: keyof InvoiceHeader,
    value: string | number
  ) => void;
  onItemChange: (
    itemId: string,
    field: "code" | "description" | "quantity" | "unitPrice" | "amount",
    value: string | number
  ) => void;
  onDownload: () => void;
  onSave: () => void;
  onReload: () => void;
}

const headerFields: Array<{
  key: keyof InvoiceHeader;
  label: string;
  type: "text" | "number";
}> = [
  { key: "invoiceNumber", label: "N.º de factura", type: "text" },
  { key: "date", label: "Fecha", type: "text" },
  { key: "supplier", label: "Proveedor", type: "text" },
  { key: "ruc", label: "RUC", type: "text" },
  { key: "customer", label: "Cliente", type: "text" },
  { key: "subtotal", label: "Subtotal", type: "number" },
  { key: "tax", label: "IVA", type: "number" },
  { key: "total", label: "Total", type: "number" }
];

function confidenceForItem(item: InvoiceItem): number {
  return Math.min(
    item.code.confidence,
    item.description.confidence || 100,
    item.quantity.confidence,
    item.unitPrice.confidence,
    item.amount.confidence
  );
}

export function InvoiceEditor({
  document,
  selectedItemId,
  onSelectRegion,
  onHeaderChange,
  onItemChange,
  onDownload,
  onSave,
  onReload
}: InvoiceEditorProps) {
  const [mode, setMode] = useState<"quick" | "review">("review");
  const unresolved = document.issues.filter((issue) => !issue.reviewed);
  const unreadRows = unresolved.filter(
    (issue) => issue.code === "missing-row"
  ).length;
  const calculated = useMemo(() => calculatedItemsTotal(document), [document]);
  const totalsMatch = Math.abs(calculated - document.header.total.value) <= 0.02;

  return (
    <section className="editor-pane">
      <div className="document-heading">
        <div>
          <h1>{document.fileName}</h1>
          <div className="heading-status">
            {unresolved.length ? (
              <span className="review-status">
                <AlertTriangle size={15} />
                Revisión necesaria
              </span>
            ) : (
              <span className="ready-status">
                <CheckCircle2 size={15} />
                Lista para exportar
              </span>
            )}
            <span>
              {document.items.length} filas reconstruidas
              {unreadRows ? ` · ${unreadRows} sin leer` : ""}
            </span>
          </div>
        </div>
        <div className="mode-switch" aria-label="Modo de exportación">
          <button
            type="button"
            className={mode === "quick" ? "active" : ""}
            onClick={() => setMode("quick")}
          >
            Exportación rápida
          </button>
          <button
            type="button"
            className={mode === "review" ? "active" : ""}
            onClick={() => setMode("review")}
          >
            Revisar y corregir
          </button>
        </div>
      </div>

      <div className="invoice-fields">
        {headerFields.map(({ key, label, type }) => {
          const field = document.header[key];
          const lowConfidence = field.confidence > 0 && field.confidence < 80;
          return (
            <label
              key={key}
              className={lowConfidence ? "field low-confidence" : "field"}
            >
              <span>{label}</span>
              <input
                value={String(field.value ?? "")}
                inputMode={type === "number" ? "decimal" : undefined}
                onFocus={() => onSelectRegion(field.region)}
                onChange={(event) =>
                  onHeaderChange(
                    key,
                    type === "number"
                      ? parseLocaleNumber(event.target.value)
                      : event.target.value
                  )
                }
              />
              {lowConfidence && (
                <small>{Math.round(field.confidence)}% de confianza</small>
              )}
            </label>
          );
        })}
      </div>

      <div className="table-frame">
        <table className="invoice-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Código</th>
              <th>Descripción</th>
              <th>Cantidad</th>
              <th>Precio unitario</th>
              <th>Importe</th>
              <th>Confianza</th>
            </tr>
          </thead>
          <tbody>
            {document.items.map((item) => {
              const confidence = confidenceForItem(item);
              const rowIssue = document.issues.some(
                (issue) => issue.itemId === item.id && !issue.reviewed
              );
              return (
                <tr
                  key={item.id}
                  className={[
                    rowIssue ? "needs-review" : "",
                    selectedItemId === item.id ? "selected" : ""
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() =>
                    onSelectRegion(item.code.region, item.id)
                  }
                >
                  <td>{item.row}</td>
                  <td>
                    <input
                      aria-label={`Código fila ${item.row}`}
                      value={item.code.value}
                      onFocus={() =>
                        onSelectRegion(item.code.region, item.id)
                      }
                      onChange={(event) =>
                        onItemChange(item.id, "code", event.target.value)
                      }
                    />
                  </td>
                  <td>
                    <input
                      aria-label={`Descripción fila ${item.row}`}
                      value={item.description.value}
                      onFocus={() =>
                        onSelectRegion(item.description.region, item.id)
                      }
                      onChange={(event) =>
                        onItemChange(item.id, "description", event.target.value)
                      }
                    />
                  </td>
                  <td>
                    <input
                      aria-label={`Cantidad fila ${item.row}`}
                      inputMode="decimal"
                      value={item.quantity.value}
                      onFocus={() =>
                        onSelectRegion(item.quantity.region, item.id)
                      }
                      onChange={(event) =>
                        onItemChange(
                          item.id,
                          "quantity",
                          parseLocaleNumber(event.target.value)
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      aria-label={`Precio unitario fila ${item.row}`}
                      inputMode="decimal"
                      value={item.unitPrice.value}
                      onFocus={() =>
                        onSelectRegion(item.unitPrice.region, item.id)
                      }
                      onChange={(event) =>
                        onItemChange(
                          item.id,
                          "unitPrice",
                          parseLocaleNumber(event.target.value)
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      aria-label={`Importe fila ${item.row}`}
                      inputMode="decimal"
                      value={item.amount.value}
                      onFocus={() =>
                        onSelectRegion(item.amount.region, item.id)
                      }
                      onChange={(event) =>
                        onItemChange(
                          item.id,
                          "amount",
                          parseLocaleNumber(event.target.value)
                        )
                      }
                    />
                  </td>
                  <td>
                    <span
                      className={
                        confidence < 80
                          ? "confidence warning"
                          : "confidence"
                      }
                    >
                      {Math.round(confidence)}%
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!document.items.length && (
          <div className="table-empty">
            No se detectaron productos. Revisa la calidad de la imagen o vuelve
            a procesarla con mayor contraste.
          </div>
        )}
      </div>

      <div className="reconciliation">
        {totalsMatch ? (
          <CheckCircle2 size={19} aria-hidden="true" />
        ) : (
          <AlertTriangle size={19} aria-hidden="true" />
        )}
        <span>
          Total calculado <strong>{formatMoney(calculated)}</strong>
        </span>
        <span>·</span>
        <span>
          Documento <strong>{formatMoney(document.header.total.value)}</strong>
        </span>
        <span>·</span>
        <strong>{totalsMatch ? "Coincide" : "Revisar diferencia"}</strong>
      </div>

      <footer className="editor-actions">
        <button className="secondary-button" type="button" onClick={onReload}>
          <RefreshCcw size={18} />
          Volver a cargar
        </button>
        <button className="secondary-button" type="button" onClick={onSave}>
          <FolderDown size={18} />
          Guardar en historial
        </button>
        <button
          className="primary-button"
          type="button"
          onClick={onDownload}
        >
          <Download size={18} />
          {mode === "quick" && unresolved.length
            ? "Descargar con advertencias"
            : "Descargar Excel"}
        </button>
      </footer>
    </section>
  );
}
