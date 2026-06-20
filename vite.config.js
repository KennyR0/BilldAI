import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
    plugins: [
        react(),
        VitePWA({
            registerType: "prompt",
            includeAssets: ["favicon.svg", "tessdata/spa.traineddata.gz"],
            manifest: {
                name: "BilledAI",
                short_name: "BilledAI",
                description: "Convierte facturas ecuatorianas a Excel de forma privada.",
                theme_color: "#0f5b45",
                background_color: "#f8f6f0",
                display: "standalone",
                start_url: "/",
                icons: [
                    {
                        src: "/pwa-192.svg",
                        sizes: "192x192",
                        type: "image/svg+xml",
                        purpose: "any"
                    },
                    {
                        src: "/pwa-512.svg",
                        sizes: "512x512",
                        type: "image/svg+xml",
                        purpose: "any maskable"
                    }
                ]
            },
            workbox: {
                globPatterns: ["**/*.{js,css,html,svg,woff2,wasm,gz}"],
                maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
                navigateFallback: "/index.html",
                cleanupOutdatedCaches: true
            }
        })
    ],
    build: {
        sourcemap: false,
        chunkSizeWarningLimit: 1800,
        rollupOptions: {
            output: {
                manualChunks: {
                    pdf: ["pdfjs-dist"],
                    ocr: ["tesseract.js"],
                    excel: ["exceljs"]
                }
            }
        }
    },
    test: {
        environment: "jsdom",
        setupFiles: "./tests/setup.ts",
        coverage: {
            reporter: ["text", "html"]
        }
    }
});
