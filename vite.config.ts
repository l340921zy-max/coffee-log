import { fileURLToPath, URL } from 'node:url';
import { createReadStream, readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
const OCR_ASSETS = [
  ['worker.min.js', 'node_modules/tesseract.js/dist/worker.min.js'],
  ['core/tesseract-core-lstm.wasm.js', 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js'],
  ['core/tesseract-core-lstm.wasm', 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm'],
  ['core/tesseract-core-simd-lstm.wasm.js', 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js'],
  ['core/tesseract-core-simd-lstm.wasm', 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm'],
  ['core/tesseract-core-relaxedsimd-lstm.wasm.js', 'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['core/tesseract-core-relaxedsimd-lstm.wasm', 'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm'],
  ['lang/chi_sim.traineddata.gz', 'node_modules/@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz'],
] as const;

function localOcrAssets(): Plugin {
  const assets = OCR_ASSETS.map(([target, source]) => ({
    target,
    source: path.resolve(projectRoot, source),
  }));
  return {
    name: 'local-ocr-assets',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = request.url?.split('?')[0];
        if (!pathname?.startsWith('/ocr/')) {
          next();
          return;
        }
        const asset = assets.find((item) => item.target === pathname.slice('/ocr/'.length));
        if (!asset) {
          next();
          return;
        }
        if (asset.target.endsWith('.js')) response.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        if (asset.target.endsWith('.wasm')) response.setHeader('Content-Type', 'application/wasm');
        if (asset.target.endsWith('.gz')) response.setHeader('Content-Type', 'application/octet-stream');
        createReadStream(asset.source).pipe(response);
      });
    },
    generateBundle() {
      for (const asset of assets) {
        this.emitFile({
          type: 'asset',
          fileName: `ocr/${asset.target}`,
          source: readFileSync(asset.source),
        });
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    localOcrAssets(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: {
        name: '快饮',
        short_name: '快饮',
        description: '快点记录，慢慢喝咖啡',
        theme_color: '#f7f5f2',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: './',
        icons: [
          { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: './icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        globIgnores: ['ocr/**'],
        runtimeCaching: [
          {
            urlPattern: /\/ocr\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'local-ocr-assets',
              expiration: { maxEntries: 10 },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
