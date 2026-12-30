import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  root: "native",
  base: "./",
  esbuild: { jsx: "automatic" },
  build: {
    outDir: "../www",
    emptyOutDir: true,
    sourcemap: false,
    target: "es2020"
  }
});
