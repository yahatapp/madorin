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

import { POST as createPlanPOST } from "../../../plans/route";
import { PUT as updatePlanPUT } from "../../../plans/[id]/route";
import { GET as getShareGET } from "../route";
import { POST as cloneSharePOST } from "../clone/route";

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

describe("/api/share/[token] auth allowlist, share toggle, and clone", () => {
  beforeEach(() => {
    mockSqlite = new DatabaseSync(":memory:");
    mockDb = drizzle(createInMemoryD1Database(mockSqlite), { schema });
    mockEnv = {
      NEXT_PUBLIC_LIFF_MOCK: "true",
      ALLOWED_LINE_USER_IDS: "Uowner,Uviewer",
      MAX_PLANS_PER_USER: "5",
    };
  });

  it("blocks non-allowlisted users with 403 and hides plans when isShared=false", async () => {
    const createRes = await createPlanPOST(
      req("POST", "http://localhost/api/plans", "Uowner", { title: "共有テスト案" }),
    );
    const created = (await createRes.json()) as { id: string; shareToken: string };

    // Blocked user gets 403
    const blockedRes = await getShareGET(
      req("GET", `http://localhost/api/share/${created.shareToken}`, "Ustranger"),
      { params: Promise.resolve({ token: created.shareToken }) },
    );
    expect(blockedRes.status).toBe(403);

    // Allowed viewer gets 200
    const viewerRes = await getShareGET(
      req("GET", `http://localhost/api/share/${created.shareToken}`, "Uviewer"),
      { params: Promise.resolve({ token: created.shareToken }) },
    );
    expect(viewerRes.status).toBe(200);
    const body = (await viewerRes.json()) as { isOwner: boolean; title: string };
    expect(body.isOwner).toBe(false);
    expect(body.title).toBe("共有テスト案");

    // Disable sharing -> 404
    await updatePlanPUT(
      req("PUT", `http://localhost/api/plans/${created.id}`, "Uowner", { isShared: false }),
      { params: Promise.resolve({ id: created.id }) },
    );
    const hiddenRes = await getShareGET(
      req("GET", `http://localhost/api/share/${created.shareToken}`, "Uviewer"),
      { params: Promise.resolve({ token: created.shareToken }) },
    );
    expect(hiddenRes.status).toBe(404);
  });

  it("clones shared plan into viewer's account and enforces 5-plan limit (409)", async () => {
    const createRes = await createPlanPOST(
      req("POST", "http://localhost/api/plans", "Uowner", { title: "元プラン" }),
    );
    const created = (await createRes.json()) as { id: string; shareToken: string };

    for (let i = 1; i <= 5; i++) {
      const cloneRes = await cloneSharePOST(
        req("POST", `http://localhost/api/share/${created.shareToken}/clone`, "Uviewer", {}),
        { params: Promise.resolve({ token: created.shareToken }) },
      );
      expect(cloneRes.status).toBe(201);
    }

    const overflowRes = await cloneSharePOST(
      req("POST", `http://localhost/api/share/${created.shareToken}/clone`, "Uviewer", {}),
      { params: Promise.resolve({ token: created.shareToken }) },
    );
    expect(overflowRes.status).toBe(409);
  });
});
