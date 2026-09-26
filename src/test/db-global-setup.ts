import { execSync } from "node:child_process";
import type { TestProject } from "vitest/node";
import { readEnvFiles, testDatabaseUrl } from "./test-database";

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

// Deploy, not reset: Prisma blocks resets run by AI agents
export default function setup(project: TestProject) {
  project.provide("databaseUrl", testDatabaseUrl(readEnvFiles()));
  execSync("npx prisma migrate deploy --config prisma.test.config.ts", { stdio: "inherit" });
}
