import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { allowedUsers } from "@/db/schema";
import type { AppRuntimeMode } from "@/types/cloudflare";

export interface AuthenticatedLineUser {
  lineUserId: string;
  displayName: string;
  pictureUrl: string | null;
  authMode: AppRuntimeMode;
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

export const DEFAULT_WEB_PREVIEW_USER_ID = "web-preview-user";
export const DEFAULT_WEB_PREVIEW_DISPLAY_NAME = "Webプレビュー";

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

export function isWebPreviewEnv(env: CloudflareEnv): boolean {
  if (env.APP_RUNTIME_MODE === "line_mini_app") {
    return false;
  }
  if (env.APP_RUNTIME_MODE === "web_preview") {
    return true;
  }
  return env.NEXT_PUBLIC_LIFF_MOCK === "true";
}

function safeDecodeHeader(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return trimmed;
  }
}

export async function verifyLineRequest(
  request: Request,
  env: CloudflareEnv,
  db: AppDatabase | null,
): Promise<LineAuthResult> {
  const webPreviewMode = isWebPreviewEnv(env);
  const token = extractIdToken(request);

  if (webPreviewMode && (!token || token === "mock-id-token" || token === "web-preview-token")) {
    const previewUserId =
      request.headers.get("x-web-preview-user-id")?.trim() ||
      request.headers.get("x-mock-line-user-id")?.trim() ||
      DEFAULT_WEB_PREVIEW_USER_ID;
    const previewName =
      safeDecodeHeader(request.headers.get("x-web-preview-name")) ||
      safeDecodeHeader(request.headers.get("x-mock-line-name")) ||
      DEFAULT_WEB_PREVIEW_DISPLAY_NAME;

    const allowed = await isLineUserAllowed(previewUserId, env, db);
    if (!allowed) {
      return {
        ok: false,
        status: 403,
        error: "このアカウントIDは利用許可リストに登録されていません。",
      };
    }

    return {
      ok: true,
      user: {
        lineUserId: previewUserId,
        displayName: previewName,
        pictureUrl: null,
        authMode: "web_preview",
        isMock: true,
      },
    };
  }

  if (!token) {
    return {
      ok: false,
      status: 401,
      error: "LINEミニアプリの認証トークンが見つかりません。",
    };
  }

  const channelId = env.LINE_MINI_APP_CHANNEL_ID || env.LINE_CHANNEL_ID;
  if (!channelId) {
    return {
      ok: false,
      status: 500,
      error: "LINE_MINI_APP_CHANNEL_ID が設定されていません。",
    };
  }

  const verifyResponse = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      id_token: token,
      client_id: channelId,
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
      authMode: "line_mini_app",
      isMock: false,
    },
  };
}
