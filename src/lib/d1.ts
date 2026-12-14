import { getCloudflareContext } from "@opennextjs/cloudflare";

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<unknown>;
}

export interface D1Database {
  prepare(query: string): D1Statement;
  batch<T = unknown>(statements: D1Statement[]): Promise<T[]>;
}

export function getD1(): D1Database {
  const context = getCloudflareContext() as unknown as {
    env?: { DB?: D1Database };
  };
  if (!context.env?.DB) {
    throw new Error("Cloudflare D1 binding DB is not configured for this deployment.");
  }
  return context.env.DB;
}
