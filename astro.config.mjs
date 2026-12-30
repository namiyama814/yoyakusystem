import { defineConfig } from "astro/config";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
  outDir: "./site",
  vite: { plugins: [tailwind()] },
});
