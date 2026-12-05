import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// .mts: el proyecto no declara "type": "module", así que así Vitest carga la configuración como ESM sin avisos.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["tests/**/*.test.ts"] },
});
