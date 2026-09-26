import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    // These wipe a database, so only npm run test:db runs them
    exclude: [...configDefaults.exclude, "**/*.db.test.ts"],
  },
});
