import { resolve } from "node:path";
import { defineConfig } from "vite";
import glsl from "vite-plugin-glsl";
import {
  BASE_SECURITY_HEADERS,
  PRODUCTION_SECURITY_HEADERS,
} from "./src/js/config/security-headers.js";

export default defineConfig({
  plugins: [glsl()],
  publicDir: "public",
  base: "./",
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "src"),
    },
  },
  server: {
    host: "localhost",
    open: true,
    port: 1234,
    headers: BASE_SECURITY_HEADERS,
  },
  preview: {
    host: "localhost",
    port: 4173,
    headers: PRODUCTION_SECURITY_HEADERS,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
  },
});
