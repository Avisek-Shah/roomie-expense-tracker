import { defineConfig } from "prisma/config";
import { readEnvFiles, testDatabaseUrl } from "./src/test/test-database";

// Only for migrating the test database; never reads DATABASE_URL
export default defineConfig({
  schema: "src/prisma/schema.prisma",
  migrations: { path: "src/prisma/migrations" },
  datasource: { url: testDatabaseUrl(readEnvFiles()) },
});
