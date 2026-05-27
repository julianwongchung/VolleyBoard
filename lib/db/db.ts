import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.warn("DATABASE_URL is not set. API routes will fail until Supabase PostgreSQL is configured.");
}

const queryClient = postgres(databaseUrl ?? "postgres://placeholder:placeholder@localhost:5432/placeholder", {
  max: 1,
  connect_timeout: 1,
  prepare: false
});

export const db = drizzle(queryClient, { schema });
