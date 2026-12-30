import { defineConfig } from "vite";

export default defineConfig({
  root: "native",
  base: "./",
  build: {
    outDir: "../www",
    emptyOutDir: true,
    sourcemap: false,
    target: "es2022"
  }
});
