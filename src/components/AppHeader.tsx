import { History, LockKeyhole, Settings2, Upload } from "lucide-react";

interface AppHeaderProps {
  view: "process" | "history";
  onViewChange: (view: "process" | "history") => void;
  onSettings: () => void;
}

export function AppHeader({
  view,
  onViewChange,
  onSettings
}: AppHeaderProps) {
  return (
    <header className="app-header">
      <button
        className="brand"
        type="button"
        onClick={() => onViewChange("process")}
        aria-label="Ir a procesar facturas"
      >
        BilledAI
      </button>
      <nav className="primary-nav" aria-label="Navegación principal">
        <button
          className={view === "process" ? "nav-link active" : "nav-link"}
          type="button"
          onClick={() => onViewChange("process")}
        >
          <Upload size={17} aria-hidden="true" />
          Procesar facturas
        </button>
        <button
          className={view === "history" ? "nav-link active" : "nav-link"}
          type="button"
          onClick={() => onViewChange("history")}
        >
          <History size={17} aria-hidden="true" />
          Historial local
        </button>
      </nav>
      <div className="header-meta">
        <span className="privacy-label">
          <LockKeyhole size={16} aria-hidden="true" />
          Procesamiento privado
        </span>
        <button
          className="icon-button"
          type="button"
          onClick={onSettings}
          aria-label="Abrir ajustes de procesamiento"
        >
          <Settings2 size={20} />
        </button>
      </div>
    </header>
  );
}
