import { Pool as NeonPool } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema/index";

/**
 * Client PostgreSQL + Drizzle (agent.md §4).
 * - Local (Homebrew/Docker) : driver node-postgres (pg, pool TCP).
 * - Production Neon : driver serverless Pool (WebSocket), compatible `.transaction()`.
 * Import paresseux : aucun accès DB au chargement — brancher via getDb() côté serveur.
 */
export function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL manquant — voir .env.example");
  }
  return url;
}

function isNeonUrl(url: string): boolean {
  return url.includes("neon.tech");
}

export type Database = NodePgDatabase<typeof schema>;

export function createDb(): Database {
  const url = getDatabaseUrl();
  if (isNeonUrl(url)) {
    const pool = new NeonPool({ connectionString: url });
    return drizzleNeon(pool, { schema }) as unknown as Database;
  }
  const pool = new Pool({ connectionString: url });
  return drizzlePg(pool, { schema });
}

let cached: Database | undefined;

export function getDb(): Database {
  cached ??= createDb();
  return cached;
}
