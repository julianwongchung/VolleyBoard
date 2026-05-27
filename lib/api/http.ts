import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ApiError, isApiError } from "./errors";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function created<T>(data: T) {
  return ok(data, 201);
}

export function handleRouteError(error: unknown) {
  console.error(error);

  if (isApiError(error)) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "Validation failed.", issues: error.flatten() },
      { status: 422 }
    );
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      {
        error:
          "DATABASE_URL is missing in .env.local. Add your Supabase Postgres connection string, restart the local service, then refresh."
      },
      { status: 503 }
    );
  }

  if (isDatabaseConnectionError(error)) {
    return NextResponse.json(
      {
        error:
          "Could not connect to Supabase Postgres. Check DATABASE_URL, network access, and that your Supabase database is running."
      },
      { status: 503 }
    );
  }

  return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
}

export async function readJson<T>(request: Request) {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ApiError("Request body must be valid JSON.", 400);
  }
}

function isDatabaseConnectionError(error: unknown) {
  const text = error instanceof Error ? `${error.message} ${JSON.stringify(error)}` : String(error);
  return (
    text.includes("ECONNREFUSED") ||
    text.includes("ENOTFOUND") ||
    text.includes("ETIMEDOUT") ||
    text.includes("Connection terminated") ||
    text.includes("Failed query")
  );
}
