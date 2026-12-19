import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// Served from https://tsheehan11.github.io/hybrid-athletics/ in production.
export default defineConfig({
  base: "/hybrid-athletics/",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/*.png", "icons/icon.svg", "sprites/*.png"],
      manifest: {
        name: "Hybrid Athletics",
        short_name: "Hybrid",
        description: "Training log for calisthenics, gym and sport, with a pet that grows as you train.",
        theme_color: "#0B1620",
        background_color: "#0B1620",
        display: "standalone",
        start_url: ".",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: { globPatterns: ["**/*.{js,css,html,png,svg,woff2}"], maximumFileSizeToCacheInBytes: 4 * 1024 * 1024 },
    }),
  ],
  test: { environment: "node", include: ["src/**/*.test.{ts,tsx}"] },
});
