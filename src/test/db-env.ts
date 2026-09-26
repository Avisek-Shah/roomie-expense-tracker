import { inject } from "vitest";

// Points Prisma at the test copy before any test file imports it
process.env.DATABASE_URL = inject("databaseUrl");
