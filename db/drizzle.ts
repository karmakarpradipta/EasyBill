import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "@/db/schema";

neonConfig.poolQueryViaFetch = true;

const globalForDb = globalThis as unknown as {
  pool?: Pool;
  poolErrorListenerAttached?: boolean;
};

const pool =
  globalForDb.pool ??
  new Pool({
    connectionString: process.env.DATABASE_URL!,
    max: 10,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 20_000,
  });

if (!globalForDb.poolErrorListenerAttached) {
  pool.on("error", (error: unknown) => {
    console.error("[db] Unexpected Neon pool client error:", error);
  });
  globalForDb.poolErrorListenerAttached = true;
}

if (process.env.NODE_ENV !== "production") {
  globalForDb.pool = pool;
}

export const db = drizzle({ client: pool, schema });
