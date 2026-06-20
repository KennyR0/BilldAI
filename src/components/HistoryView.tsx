import { useLiveQuery } from "dexie-react-hooks";
import {
  FileSpreadsheet,
  FolderOpen,
  ShieldX,
  Trash2
} from "lucide-react";
import { billedDb, clearLocalData, deleteDocument } from "../lib/storage";
import type { StoredInvoiceDocument } from "../types/invoice";

interface HistoryViewProps {
  onOpen: (document: StoredInvoiceDocument) => void;
}

export function HistoryView({ onOpen }: HistoryViewProps) {
  const documents = useLiveQuery(
    () => billedDb.documents.orderBy("updatedAt").reverse().toArray(),
    []
  );

  return (
    <main className="history-shell">
      <div className="history-heading">
        <div>
          <p className="section-number">ARCHIVO PRIVADO</p>
          <h1>Historial local</h1>
          <p>Estas conversiones solo existen en este navegador.</p>
        </div>
        {!!documents?.length && (
          <button
            className="danger-button"
            type="button"
            onClick={() => void clearLocalData()}
          >
            <ShieldX size={18} />
            Borrar todos los datos
          </button>
        )}
      </div>

      {!documents?.length ? (
        <section className="empty-history">
          <FolderOpen size={30} aria-hidden="true" />
          <h2>Todavía no guardaste conversiones</h2>
          <p>
            Usa “Guardar en historial” después de revisar una factura. Los
            originales nunca se almacenan.
          </p>
        </section>
      ) : (
        <div className="history-table-wrap">
          <table className="history-table">
            <thead>
              <tr>
                <th>Documento</th>
                <th>Factura</th>
                <th>Proveedor</th>
                <th>Productos</th>
                <th>Total</th>
                <th>Actualizado</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {documents.map((document) => (
                <tr key={document.id}>
                  <td>
                    <FileSpreadsheet size={18} aria-hidden="true" />
                    {document.fileName}
                  </td>
                  <td>{document.header.invoiceNumber.value || "Sin número"}</td>
                  <td>{document.header.supplier.value || "Sin proveedor"}</td>
                  <td>{document.items.length}</td>
                  <td>
                    {new Intl.NumberFormat("es-EC", {
                      style: "currency",
                      currency: "USD"
                    }).format(document.header.total.value)}
                  </td>
                  <td>
                    {new Intl.DateTimeFormat("es-EC", {
                      dateStyle: "medium",
                      timeStyle: "short"
                    }).format(new Date(document.updatedAt))}
                  </td>
                  <td>
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => onOpen(document)}
                    >
                      Abrir
                    </button>
                    <button
                      className="icon-button danger"
                      type="button"
                      onClick={() => void deleteDocument(document.id)}
                      aria-label={`Eliminar ${document.fileName}`}
                    >
                      <Trash2 size={17} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
