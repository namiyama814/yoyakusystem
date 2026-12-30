import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/worker.ts" with { type: "cf-worker" };
export default defineConfig({
  worker: {
    name: "shizukana-sofa",
    compatibilityDate: "2026-12-01",
    entrypoint,
    assets: { runWorkerFirst: ["/api/*"], htmlHandling: "drop-trailing-slash" },
    observability: {
      enabled: true,
      logs: { enabled: true },
      traces: { enabled: true, headSamplingRate: 0.05 },
    },
    env: {
      DB: bindings.d1({ name: "sofa-reservations" }),
      FAMILY_KEY: bindings.secret(),
    },
  },
});
