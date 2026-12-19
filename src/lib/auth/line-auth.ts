import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { allowedUsers } from "@/db/schema";

export interface AuthenticatedLineUser {
  lineUserId: string;
  displayName: string;
  pictureUrl: string | null;
  isMock: boolean;
}

export type LineAuthResult =
  | { ok: true; user: AuthenticatedLineUser }
  | { ok: false; status: 401 | 403 | 500; error: string };

interface LineVerifyResponse {
  sub?: string;
  name?: string;
  picture?: string;
  error?: string;
  error_description?: string;
}

export function parseAllowedLineUserIds(raw?: string | null): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((entry) => entry.trim())
      .filter((entry) => entry.length > 0),
  );
}

export async function isLineUserAllowed(
  lineUserId: string,
  env: CloudflareEnv,
  db: AppDatabase | null,
): Promise<boolean> {
  const envAllowlist = parseAllowedLineUserIds(env.ALLOWED_LINE_USER_IDS);
  if (envAllowlist.has("*")) {
    return true;
  }
  if (envAllowlist.has(lineUserId)) {
    return true;
  }
  if (!db) {
    return false;
  }

  const matched = await db
    .select({ lineUserId: allowedUsers.lineUserId })
    .from(allowedUsers)
    .where(
      and(
        eq(allowedUsers.lineUserId, lineUserId),
        eq(allowedUsers.isActive, true),
      ),
    )
    .limit(1);

  return matched.length > 0;
}

function extractIdToken(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }
  const lineTokenHeader = request.headers.get("x-line-id-token");
  return lineTokenHeader?.trim() || null;
}

export async function verifyLineRequest(
  request: Request,
  env: CloudflareEnv,
  db: AppDatabase | null,
): Promise<LineAuthResult> {
  const mockEnabled = env.NEXT_PUBLIC_LIFF_MOCK === "true";
  const token = extractIdToken(request);

  if (mockEnabled && (!token || token === "mock-id-token")) {
    const mockUserId =
      request.headers.get("x-mock-line-user-id")?.trim() ||
      "U0000000000000000000000000000mock";
    const mockName =
      request.headers.get("x-mock-line-name")?.trim() || "テスト施主";

    const allowed = await isLineUserAllowed(mockUserId, env, db);
    if (!allowed) {
      return {
        ok: false,
        status: 403,
        error: "このLINEアカウントIDは利用許可リストに登録されていません。",
      };
    }

    return {
      ok: true,
      user: {
        lineUserId: mockUserId,
        displayName: mockName,
        pictureUrl: null,
        isMock: true,
      },
    };
  }

  if (!token) {
    return {
      ok: false,
      status: 401,
      error: "LINEログイン認証トークンが見つかりません。",
    };
  }

  if (!env.LINE_CHANNEL_ID) {
    return {
      ok: false,
      status: 500,
      error: "LINE_CHANNEL_ID が設定されていません。",
    };
  }

  const verifyResponse = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      id_token: token,
      client_id: env.LINE_CHANNEL_ID,
    }),
  });

  if (!verifyResponse.ok) {
    return {
      ok: false,
      status: 401,
      error: "LINE IDトークンの検証に失敗しました。",
    };
  }

  const payload = (await verifyResponse.json()) as LineVerifyResponse;
  if (!payload.sub) {
    return {
      ok: false,
      status: 401,
      error: "LINE ユーザーIDを取得できませんでした。",
    };
  }

  const allowed = await isLineUserAllowed(payload.sub, env, db);
  if (!allowed) {
    return {
      ok: false,
      status: 403,
      error: "このLINEアカウントIDは利用許可リストに登録されていません。",
    };
  }

  return {
    ok: true,
    user: {
      lineUserId: payload.sub,
      displayName: payload.name || "LINEユーザー",
      pictureUrl: payload.picture ?? null,
      isMock: false,
    },
  };
}
