import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const APP_BASE = "/web_app/";

function manualChunks(id) {
  if (typeof id !== "string") return;

  if (id.includes("node_modules/recharts/")) {
    return "vendor-recharts";
  }
}

export default defineConfig({
  base: APP_BASE,
  server: {
    proxy: {
      "/static_files": {
        target: "https://branzy.app",
        changeOrigin: true,
        secure: true,
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src/PWA",
      filename: "service-worker.js",

      // Новая версия применяется по кнопке в плашке. Регистрируем воркер сами
      // (src/PWA/appUpdate.js), чтобы не перезагружать страницу без спроса.
      registerType: "prompt",
      injectRegister: false,

      injectManifest: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // WASM сегментации для размытия фона (~9 МБ) нужен только в звонке с
        // эффектом: в precache его не кладём, браузер возьмёт его по запросу.
        globIgnores: ["**/mediapipe/**"],
      },

      manifest: {
        name: "Branzy",
        short_name: "Branzy",
        id: APP_BASE,
        start_url: APP_BASE,
        scope: APP_BASE,
        display: "standalone",
        background_color: "#0f172a",
        theme_color: "#0f172a",
        icons: [
          { src: "icons/192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/512.png", sizes: "512x512", type: "image/png" },
          {
            src: "icons/512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any maskable",
          },
        ],
      },

      // чтобы тестировать PWA локально по https/и т.п. — опционально
      devOptions: {
        enabled: true,
        type: "module",
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks,
      },
    },
  },
});
