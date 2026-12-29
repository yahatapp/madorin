import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { drizzle } from "drizzle-orm/d1";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";

let mockEnv: CloudflareEnv = {};
let mockDb: ReturnType<typeof drizzle<typeof schema>> | null = null;
let mockSqlite: DatabaseSync;

vi.mock("@/db", () => ({
  getCloudflareBindings: vi.fn(async () => mockEnv),
  getDb: vi.fn(async () => mockDb),
}));

import { POST as createPlanPOST } from "../../route";
import { DELETE as deletePlanDELETE, GET as getPlanGET, PUT as updatePlanPUT } from "../route";

function createInMemoryD1Database(sqlite: DatabaseSync): D1Database {
  const migrationsDir = path.resolve(import.meta.dirname, "../../../../../../drizzle/migrations");
  const sqlFiles = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of sqlFiles) {
    const content = readFileSync(path.join(migrationsDir, file), "utf-8");
    for (const stmt of content.split("--> statement-breakpoint")) {
      if (stmt.trim().length > 0) sqlite.exec(stmt);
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
        const rows = sqlite.prepare(sqlText).all(...params).map((r) => ({ ...r }));
        return { results: rows, success: true, meta: {} };
      },
      async first() {
        const row = sqlite.prepare(sqlText).get(...params);
        return row ? { ...row } : null;
      },
      async run() {
        const info = sqlite.prepare(sqlText).run(...params);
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
    prepare: (sqlText: string) => makePrepared(sqlText),
    async batch(statements: Array<{ sqlText?: string; params?: SQLInputValue[] }>) {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const s of statements) {
          const sqlText = s.sqlText ?? "";
          const params = s.params ?? [];
          const stmt = sqlite.prepare(sqlText);
          if (/\breturning\b/i.test(sqlText) || /^\s*select\b/i.test(sqlText)) {
            results.push({
              results: stmt.all(...params).map((r) => ({ ...r })),
              success: true,
              meta: {},
            });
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
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
    },
  } as unknown as D1Database;
}

function req(method: string, url: string, userId: string, body?: unknown) {
  return new Request(url, {
    method,
    headers: {
      authorization: "Bearer mock-id-token",
      "x-mock-line-user-id": userId,
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("/api/plans/[id] CRUD & owner isolation", () => {
  beforeEach(() => {
    mockSqlite = new DatabaseSync(":memory:");
    mockDb = drizzle(createInMemoryD1Database(mockSqlite), { schema });
    mockEnv = {
      NEXT_PUBLIC_LIFF_MOCK: "true",
      ALLOWED_LINE_USER_IDS: "Uowner,Uother",
      MAX_PLANS_PER_USER: "5",
    };
  });

  it("supports GET/PUT/DELETE for owner and blocks access by another user", async () => {
    const createRes = await createPlanPOST(
      req("POST", "http://localhost/api/plans", "Uowner", { title: "初期案" }),
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { id: string };

    // Another user cannot read/update/delete
    expect(
      (await getPlanGET(req("GET", `http://localhost/api/plans/${created.id}`, "Uother"), {
        params: Promise.resolve({ id: created.id }),
      })).status,
    ).toBe(404);
    expect(
      (
        await updatePlanPUT(
          req("PUT", `http://localhost/api/plans/${created.id}`, "Uother", { title: "乗っ取り" }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await deletePlanDELETE(
          req("DELETE", `http://localhost/api/plans/${created.id}`, "Uother"),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(404);

    // Owner updates title and isShared
    const putRes = await updatePlanPUT(
      req("PUT", `http://localhost/api/plans/${created.id}`, "Uowner", {
        title: "更新後プラン",
        isShared: false,
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(putRes.status).toBe(200);
    const updated = (await putRes.json()) as { title: string; isShared: boolean };
    expect(updated.title).toBe("更新後プラン");
    expect(updated.isShared).toBe(false);

    // Owner deletes
    const delRes = await deletePlanDELETE(
      req("DELETE", `http://localhost/api/plans/${created.id}`, "Uowner"),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(delRes.status).toBe(200);

    // Gone after delete
    expect(
      (
        await getPlanGET(req("GET", `http://localhost/api/plans/${created.id}`, "Uowner"), {
          params: Promise.resolve({ id: created.id }),
        })
      ).status,
    ).toBe(404);
  });
});
