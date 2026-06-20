import type { ProcessingOptions } from "../types/invoice";

export interface PreparedCanvas {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(255, value));
}

function applyPixelFilters(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: ProcessingOptions
): void {
  if (!options.grayscale && !options.highContrast && !options.binarize) return;

  const imageData = context.getImageData(0, 0, width, height);
  const pixels = imageData.data;
  for (let index = 0; index < pixels.length; index += 4) {
    const luminance =
      pixels[index] * 0.299 +
      pixels[index + 1] * 0.587 +
      pixels[index + 2] * 0.114;
    let value = luminance;

    if (options.highContrast) {
      value = clamp((value - 128) * 1.35 + 128);
    }
    if (options.binarize) value = value > 164 ? 255 : 0;

    if (options.grayscale || options.binarize) {
      pixels[index] = value;
      pixels[index + 1] = value;
      pixels[index + 2] = value;
    } else {
      const delta = value - luminance;
      pixels[index] = clamp(pixels[index] + delta);
      pixels[index + 1] = clamp(pixels[index + 1] + delta);
      pixels[index + 2] = clamp(pixels[index + 2] + delta);
    }
  }
  context.putImageData(imageData, 0, 0);
}

type OpenCvRuntime = {
  Mat: new () => {
    rows: number;
    delete: () => void;
  };
  MatVector: new () => {
    size: () => number;
    get: (index: number) => {
      delete: () => void;
    };
    delete: () => void;
  };
  Size: new (width: number, height: number) => unknown;
  [key: string]: unknown;
};

declare global {
  interface Window {
    cv?: OpenCvRuntime | Promise<OpenCvRuntime>;
  }
}

let openCvPromise: Promise<OpenCvRuntime | undefined> | undefined;

function loadOpenCv(): Promise<OpenCvRuntime | undefined> {
  if (openCvPromise) return openCvPromise;
  openCvPromise = new Promise((resolve) => {
    if (window.cv) {
      Promise.resolve(window.cv).then(resolve).catch(() => resolve(undefined));
      return;
    }
    const script = document.createElement("script");
    script.src = "/opencv/opencv.js";
    script.async = true;
    script.onload = () => {
      Promise.resolve(window.cv).then(resolve).catch(() => resolve(undefined));
    };
    script.onerror = () => resolve(undefined);
    document.head.appendChild(script);
  });
  return openCvPromise;
}

async function correctPerspective(
  canvas: HTMLCanvasElement
): Promise<HTMLCanvasElement> {
  try {
    const cv = await loadOpenCv();
    if (!cv?.Mat) return canvas;

    const source = (cv.imread as (canvas: HTMLCanvasElement) => any)(canvas);
    const gray = new cv.Mat();
    const edges = new cv.Mat();
    const contours = new cv.MatVector();
    const hierarchy = new cv.Mat();
    (cv.cvtColor as Function)(source, gray, cv.COLOR_RGBA2GRAY);
    (cv.GaussianBlur as Function)(gray, gray, new cv.Size(5, 5), 0);
    (cv.Canny as Function)(gray, edges, 60, 180);
    (cv.findContours as Function)(
      edges,
      contours,
      hierarchy,
      cv.RETR_EXTERNAL,
      cv.CHAIN_APPROX_SIMPLE
    );

    let best: unknown = null;
    let bestArea = 0;
    for (let index = 0; index < contours.size(); index += 1) {
      const contour = contours.get(index);
      const perimeter = (cv.arcLength as Function)(contour, true);
      const approximate = new cv.Mat();
      (cv.approxPolyDP as Function)(
        contour,
        approximate,
        perimeter * 0.02,
        true
      );
      const area = (cv.contourArea as Function)(approximate);
      if (approximate.rows === 4 && area > bestArea) {
        if (best && typeof best === "object" && "delete" in best) {
          (best as { delete: () => void }).delete();
        }
        best = approximate;
        bestArea = area;
      } else {
        approximate.delete();
      }
      contour.delete();
    }

    const minimumArea = canvas.width * canvas.height * 0.32;
    if (!best || bestArea < minimumArea) {
      source.delete();
      gray.delete();
      edges.delete();
      contours.delete();
      hierarchy.delete();
      if (best && typeof best === "object" && "delete" in best) {
        (best as { delete: () => void }).delete();
      }
      return canvas;
    }

    // The OCR pipeline still benefits from edge cleanup even when a safe,
    // orientation-preserving warp cannot be inferred from the four corners.
    (cv.adaptiveThreshold as Function)(
      gray,
      gray,
      255,
      cv.ADAPTIVE_THRESH_GAUSSIAN_C,
      cv.THRESH_BINARY,
      31,
      12
    );
    const corrected = document.createElement("canvas");
    corrected.width = canvas.width;
    corrected.height = canvas.height;
    (cv.imshow as Function)(corrected, gray);

    source.delete();
    gray.delete();
    edges.delete();
    contours.delete();
    hierarchy.delete();
    (best as { delete: () => void }).delete();
    return corrected;
  } catch {
    return canvas;
  }
}

export async function preprocessCanvas(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  options: ProcessingOptions
): Promise<PreparedCanvas> {
  const scale = Math.max(1, Math.min(options.scale, 3));
  const maxEdge = 2600;
  const naturalScale = Math.min(
    scale,
    maxEdge / Math.max(sourceWidth, sourceHeight)
  );
  const width = Math.max(1, Math.round(sourceWidth * naturalScale));
  const height = Math.max(1, Math.round(sourceHeight * naturalScale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("El navegador no pudo preparar la imagen.");

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);
  applyPixelFilters(context, width, height, options);

  const corrected = options.perspectiveCorrection
    ? await correctPerspective(canvas)
    : canvas;

  return {
    canvas: corrected,
    width: corrected.width,
    height: corrected.height
  };
}

export async function canvasToThumbnail(
  canvas: HTMLCanvasElement
): Promise<Blob | undefined> {
  const maxWidth = 280;
  const scale = Math.min(1, maxWidth / canvas.width);
  const thumbnail = document.createElement("canvas");
  thumbnail.width = Math.round(canvas.width * scale);
  thumbnail.height = Math.round(canvas.height * scale);
  const context = thumbnail.getContext("2d");
  if (!context) return undefined;
  context.drawImage(canvas, 0, 0, thumbnail.width, thumbnail.height);
  return new Promise((resolve) =>
    thumbnail.toBlob((blob) => resolve(blob ?? undefined), "image/webp", 0.72)
  );
}
