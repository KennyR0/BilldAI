import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minus,
  Plus,
  RotateCw
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { OCRPage, RegionRef } from "../types/invoice";

interface DocumentViewerProps {
  pages: OCRPage[];
  selectedPage: number;
  selectedRegion?: RegionRef;
  onPageChange: (page: number) => void;
}

export function DocumentViewer({
  pages,
  selectedPage,
  selectedRegion,
  onPageChange
}: DocumentViewerProps) {
  const [zoom, setZoom] = useState(68);
  const [rotation, setRotation] = useState(0);
  const activePage = pages.find((page) => page.page === selectedPage) ?? pages[0];

  useEffect(() => {
    if (selectedRegion) onPageChange(selectedRegion.page);
  }, [selectedRegion, onPageChange]);

  const highlightStyle = useMemo(() => {
    if (!selectedRegion || selectedRegion.page !== activePage?.page) return;
    return {
      left: `${selectedRegion.x}%`,
      top: `${selectedRegion.y}%`,
      width: `${selectedRegion.width}%`,
      height: `${selectedRegion.height}%`
    };
  }, [activePage?.page, selectedRegion]);

  if (!activePage) return null;

  return (
    <aside className="document-pane" aria-label="Visor del documento">
      <div className="page-rail">
        <p>Páginas ({selectedPage} de {pages.length})</p>
        <div className="thumbnail-list">
          {pages.map((page) => (
            <button
              key={page.page}
              type="button"
              className={
                page.page === activePage.page ? "thumbnail active" : "thumbnail"
              }
              onClick={() => onPageChange(page.page)}
              aria-label={`Ver página ${page.page}`}
            >
              <img src={page.previewUrl} alt="" />
              <span>{page.page}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="document-stage">
        <div className="viewer-toolbar">
          <button
            type="button"
            className="toolbar-button"
            onClick={() => setZoom((value) => Math.max(35, value - 10))}
            aria-label="Alejar"
          >
            <Minus size={17} />
          </button>
          <span>{zoom}%</span>
          <button
            type="button"
            className="toolbar-button"
            onClick={() => setZoom((value) => Math.min(150, value + 10))}
            aria-label="Acercar"
          >
            <Plus size={17} />
          </button>
          <span className="toolbar-spacer" />
          <button
            type="button"
            className="toolbar-button"
            onClick={() => setZoom(100)}
            aria-label="Ajustar a tamaño real"
          >
            <Maximize2 size={17} />
          </button>
          <button
            type="button"
            className="toolbar-button"
            onClick={() => setRotation((value) => (value + 90) % 360)}
            aria-label="Rotar página"
          >
            <RotateCw size={17} />
          </button>
        </div>

        <div className="document-scroll">
          <div
            className="document-image-wrap"
            style={{
              width: `${zoom}%`,
              transform: `rotate(${rotation}deg)`
            }}
          >
            <img
              className="document-image"
              src={activePage.previewUrl}
              alt={`Página ${activePage.page} de la factura`}
            />
            {highlightStyle && (
              <span
                className="ocr-highlight"
                style={highlightStyle}
                aria-label="Región relacionada con el dato seleccionado"
              />
            )}
          </div>
        </div>

        <div className="mobile-page-controls">
          <button
            type="button"
            disabled={selectedPage <= 1}
            onClick={() => onPageChange(selectedPage - 1)}
            aria-label="Página anterior"
          >
            <ChevronLeft size={18} />
          </button>
          <span>Página {selectedPage} de {pages.length}</span>
          <button
            type="button"
            disabled={selectedPage >= pages.length}
            onClick={() => onPageChange(selectedPage + 1)}
            aria-label="Página siguiente"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </aside>
  );
}
