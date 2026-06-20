import { cp, mkdir, access } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function copyIfPresent(source, destination, recursive = false) {
  try {
    await access(source);
    await mkdir(dirname(destination), { recursive: true });
    await cp(source, destination, { recursive, force: true });
  } catch {
    // Optional platform variants differ between package-manager versions.
  }
}

await mkdir(resolve(root, "public/tesseract"), { recursive: true });
await copyIfPresent(
  resolve(root, "node_modules/tesseract.js/dist/worker.min.js"),
  resolve(root, "public/tesseract/worker.min.js")
);
for (const coreFile of [
  "tesseract-core-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm.js",
  "tesseract-core-relaxedsimd-lstm.wasm.js"
]) {
  await copyIfPresent(
    resolve(root, "node_modules/tesseract.js-core", coreFile),
    resolve(root, "public/tesseract-core", coreFile)
  );
}
await copyIfPresent(
  resolve(root, "node_modules/@techstark/opencv-js/dist/opencv.js"),
  resolve(root, "public/opencv/opencv.js")
);
