import { getCloudflareContext } from "@opennextjs/cloudflare";
import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import * as schema from "./schema";

export type AppDatabase = DrizzleD1Database<typeof schema>;

export async function getCloudflareBindings(): Promise<CloudflareEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env;
}

export async function getDb(): Promise<AppDatabase | null> {
  const env = await getCloudflareBindings();
  if (!env.DB) {
    return null;
  }
  return drizzle(env.DB, { schema });
}
