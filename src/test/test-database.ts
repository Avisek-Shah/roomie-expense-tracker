import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

function envFile(name: string): NodeJS.Dict<string> {
  try {
    return parseEnv(readFileSync(name, "utf8"));
  } catch {
    return {};
  }
}

// Same order as Next: shell env beats .env.local, which beats .env
export function readEnvFiles(): NodeJS.Dict<string> {
  return { ...envFile(".env"), ...envFile(".env.local"), ...process.env };
}

// Each DB test run wipes this database, so it must be a copy
export function testDatabaseUrl(env: NodeJS.Dict<string>): string {
  const url = env.TEST_DATABASE_URL;
  if (!url) throw new Error("Set TEST_DATABASE_URL to run the DB tests");
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith("_test") || url === env.DATABASE_URL) {
    throw new Error(`TEST_DATABASE_URL must be a separate database ending in _test, not "${name}"`);
  }
  return url;
}
