import { env as workersEnv } from "cloudflare:workers";
import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import * as schema from "./schema";

export type AppDatabase = DrizzleD1Database<typeof schema>;

export async function getCloudflareBindings(): Promise<CloudflareEnv> {
  return workersEnv as unknown as CloudflareEnv;
}

export async function getDb(): Promise<AppDatabase | null> {
  const env = await getCloudflareBindings();
  if (!env.DB) {
    return null;
  }
  return drizzle(env.DB, { schema });
}
