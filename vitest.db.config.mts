import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/**/*.db.test.ts"],
    globalSetup: ["src/test/db-global-setup.ts"],
    setupFiles: ["src/test/db-env.ts"],
    // All files share one database, so they must take turns
    fileParallelism: false,
  },
});
