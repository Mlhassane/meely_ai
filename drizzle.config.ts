import { defineConfig } from "drizzle-kit";
import { loadLocalEnv } from "./scripts/load-local-env";

loadLocalEnv();

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/database/schema/index.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.MIGRATIONS_DATABASE_URL?.trim() || process.env.DATABASE_URL || "",
  },
});
