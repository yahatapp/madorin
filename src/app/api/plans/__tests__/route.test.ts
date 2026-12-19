import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { resolveMaxPlansPerUser } from "@/types/floor-plan";

let mockEnv: CloudflareEnv = {};
let mockDb: ReturnType<typeof drizzle<typeof schema>> | null = null;
let mockSqlite: DatabaseSync;

vi.mock("@/db", () => ({
  getCloudflareBindings: vi.fn(async () => mockEnv),
  getDb: vi.fn(async () => mockDb),
}));

import { GET, POST } from "../route";

function createInMemoryD1Database(sqlite: DatabaseSync): D1Database {
  const migrationsDir = path.resolve(import.meta.dirname, "../../../../../drizzle/migrations");
  const sqlFiles = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of sqlFiles) {
    const content = readFileSync(path.join(migrationsDir, file), "utf-8");
    const statements = content.split("--> statement-breakpoint");
    for (const stmt of statements) {
      if (stmt.trim().length > 0) {
        sqlite.exec(stmt);
      }
    }
  }

  function makePrepared(sqlText: string, params: SQLInputValue[] = []) {
    return {
      sqlText,
      params,
      bind(...nextParams: unknown[]) {
        return makePrepared(sqlText, nextParams as SQLInputValue[]);
      },
      async all() {
        const stmt = sqlite.prepare(sqlText);
        const rows = stmt.all(...params).map((row) => ({ ...row }));
        return { results: rows, success: true, meta: {} };
      },
      async first() {
        const stmt = sqlite.prepare(sqlText);
        const row = stmt.get(...params);
        return row ? { ...row } : null;
      },
      async run() {
        const stmt = sqlite.prepare(sqlText);
        const info = stmt.run(...params);
        return {
          results: [],
          success: true,
          meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
        };
      },
      async raw() {
        const stmt = sqlite.prepare(sqlText);
        stmt.setReturnArrays(true);
        return stmt.all(...params);
      },
    };
  }

  return {
    prepare(sqlText: string) {
      return makePrepared(sqlText);
    },
    async batch(statements: Array<{ sqlText?: string; params?: SQLInputValue[] }>) {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const statement of statements) {
          const sqlText = statement.sqlText ?? "";
          const params = statement.params ?? [];
          const stmt = sqlite.prepare(sqlText);
          if (/\breturning\b/i.test(sqlText) || /^\s*select\b/i.test(sqlText)) {
            const rows = stmt.all(...params).map((row) => ({ ...row }));
            results.push({ results: rows, success: true, meta: {} });
          } else {
            const info = stmt.run(...params);
            results.push({
              results: [],
              success: true,
              meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
            });
          }
        }
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
}

function makePlanRequest(method: "GET" | "POST", userId: string, title?: string): Request {
  return new Request("http://localhost/api/plans", {
    method,
    headers: {
      authorization: "Bearer mock-id-token",
      "x-mock-line-user-id": userId,
      ...(method === "POST" ? { "content-type": "application/json" } : {}),
    },
    ...(method === "POST" ? { body: JSON.stringify({ title: title ?? "間取り案" }) } : {}),
  });
}

describe("/api/plans atomic 5-plan limit", () => {
  beforeEach(() => {
    mockSqlite = new DatabaseSync(":memory:");
    const d1 = createInMemoryD1Database(mockSqlite);
    mockDb = drizzle(d1, { schema });
    mockEnv = {
      NEXT_PUBLIC_LIFF_MOCK: "true",
      ALLOWED_LINE_USER_IDS: "Uuser1,Uuser2",
      MAX_PLANS_PER_USER: "5",
    };
  });

  it("allows only one insert when two concurrent POST requests compete for the 5th slot", async () => {
    for (let i = 1; i <= 4; i++) {
      const res = await POST(makePlanRequest("POST", "Uuser1", `案${i}`));
      expect(res.status).toBe(201);
    }

    const [resA, resB] = await Promise.all([
      POST(makePlanRequest("POST", "Uuser1", "案5A")),
      POST(makePlanRequest("POST", "Uuser1", "案5B")),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const listRes = await GET(makePlanRequest("GET", "Uuser1"));
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { maxPlans: number; plans: Array<{ id: string }> };
    expect(listBody.maxPlans).toBe(5);
    expect(listBody.plans).toHaveLength(5);

    const dbCountRow = mockSqlite
      .prepare("SELECT COUNT(*) as count FROM floor_plans WHERE owner_line_user_id = ?")
      .get("Uuser1") as { count: number };
    expect(Number(dbCountRow.count)).toBe(5);
  });

  it("blocks direct SQL inserts past 5 plans per user via DB trigger without affecting other users", async () => {
    for (let i = 1; i <= 5; i++) {
      const res = await POST(makePlanRequest("POST", "Uuser1", `案${i}`));
      expect(res.status).toBe(201);
    }

    expect(() =>
      mockSqlite
        .prepare(
          `INSERT INTO floor_plans (id, owner_line_user_id, title, share_token, is_shared, plan_data_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run("direct-6", "Uuser1", "超過案", "tok-direct-6", 1, "{}", "now", "now"),
    ).toThrow(/MAX_PLANS_PER_USER_EXCEEDED/);

    const otherUserRes = await POST(makePlanRequest("POST", "Uuser2", "別ユーザー案1"));
    expect(otherUserRes.status).toBe(201);
  });

  it("clamps resolveMaxPlansPerUser to valid integers within 1..5", () => {
    expect(resolveMaxPlansPerUser(undefined)).toBe(5);
    expect(resolveMaxPlansPerUser("")).toBe(5);
    expect(resolveMaxPlansPerUser("abc")).toBe(5);
    expect(resolveMaxPlansPerUser("0")).toBe(5);
    expect(resolveMaxPlansPerUser("-2")).toBe(5);
    expect(resolveMaxPlansPerUser("3.5")).toBe(5);
    expect(resolveMaxPlansPerUser("10")).toBe(5);
    expect(resolveMaxPlansPerUser("3")).toBe(3);
  });
});
