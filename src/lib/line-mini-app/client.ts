import type { AppRuntimeMode } from "@/types/cloudflare";

export interface RuntimeConfigResponse {
  appMode: AppRuntimeMode;
  isWebPreview: boolean;
  miniAppLiffId: string;
  maxPlansPerUser: number;
  previewUserId: string;
  previewDisplayName: string;
}

export interface LineMiniAppState {
  status: "loading" | "ready" | "needs_login" | "error";
  appMode: AppRuntimeMode;
  isWebPreview: boolean;
  isInLineClient: boolean;
  miniAppLiffId: string;
  userId: string | null;
  displayName: string | null;
  pictureUrl: string | null;
  idToken: string | null;
  errorMessage: string | null;
  login: () => Promise<void>;
}

const FALLBACK_PREVIEW_USER_ID = "web-preview-user";
const FALLBACK_PREVIEW_DISPLAY_NAME = "Webプレビュー";

async function fetchRuntimeConfig(): Promise<RuntimeConfigResponse> {
  try {
    const res = await fetch("/api/runtime", { cache: "no-store" });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as RuntimeConfigResponse;
  } catch {
    return {
      appMode: "web_preview",
      isWebPreview: true,
      miniAppLiffId: "",
      maxPlansPerUser: 5,
      previewUserId: FALLBACK_PREVIEW_USER_ID,
      previewDisplayName: FALLBACK_PREVIEW_DISPLAY_NAME,
    };
  }
}

export async function loginToLineMiniApp(miniAppLiffId: string): Promise<void> {
  if (!miniAppLiffId) return;
  const liffModule = await import("@line/liff");
  const liff = liffModule.default;
  await liff.init({ liffId: miniAppLiffId });
  if (!liff.isLoggedIn()) {
    liff.login({
      redirectUri: typeof window !== "undefined" ? window.location.href : undefined,
    });
  }
}

export async function initLineMiniAppSession(): Promise<LineMiniAppState> {
  const runtime = await fetchRuntimeConfig();
  const noopLogin = async () => {};

  if (runtime.appMode === "web_preview") {
    return {
      status: "ready",
      appMode: "web_preview",
      isWebPreview: true,
      isInLineClient: false,
      miniAppLiffId: runtime.miniAppLiffId,
      userId: runtime.previewUserId || FALLBACK_PREVIEW_USER_ID,
      displayName: runtime.previewDisplayName || FALLBACK_PREVIEW_DISPLAY_NAME,
      pictureUrl: null,
      idToken: null,
      errorMessage: null,
      login: noopLogin,
    };
  }

  const miniAppLiffId = runtime.miniAppLiffId.trim();
  const triggerLogin = async () => {
    await loginToLineMiniApp(miniAppLiffId);
  };

  if (!miniAppLiffId) {
    return {
      status: "error",
      appMode: "line_mini_app",
      isWebPreview: false,
      isInLineClient: false,
      miniAppLiffId: "",
      userId: null,
      displayName: null,
      pictureUrl: null,
      idToken: null,
      errorMessage:
        "LINE_MINI_APP_LIFF_ID が設定されていません。LINEミニアプリチャネルのLIFF IDを設定してください。",
      login: noopLogin,
    };
  }

  const liffModule = await import("@line/liff");
  const liff = liffModule.default;

  await liff.init({ liffId: miniAppLiffId });
  const isInLineClient = liff.isInClient();

  if (!liff.isLoggedIn()) {
    if (isInLineClient) {
      liff.login({
        redirectUri: typeof window !== "undefined" ? window.location.href : undefined,
      });
      return {
        status: "loading",
        appMode: "line_mini_app",
        isWebPreview: false,
        isInLineClient: true,
        miniAppLiffId,
        userId: null,
        displayName: null,
        pictureUrl: null,
        idToken: null,
        errorMessage: null,
        login: triggerLogin,
      };
    }

    return {
      status: "needs_login",
      appMode: "line_mini_app",
      isWebPreview: false,
      isInLineClient: false,
      miniAppLiffId,
      userId: null,
      displayName: null,
      pictureUrl: null,
      idToken: null,
      errorMessage: null,
      login: triggerLogin,
    };
  }

  const [profile, idToken] = await Promise.all([
    liff.getProfile(),
    Promise.resolve(liff.getIDToken()),
  ]);

  return {
    status: "ready",
    appMode: "line_mini_app",
    isWebPreview: false,
    isInLineClient,
    miniAppLiffId,
    userId: profile.userId,
    displayName: profile.displayName,
    pictureUrl: profile.pictureUrl ?? null,
    idToken: idToken ?? null,
    errorMessage: null,
    login: triggerLogin,
  };
}

/**
 * 共有URLを生成する。
 * - 本番 LINE ミニアプリモード時は https://miniapp.line.me/{liffId}/share/{token}
 * - 通常 Web プレビューモード時は {origin}/share/{token}
 */
export function buildPlanShareUrl(
  shareToken: string,
  session: Pick<LineMiniAppState, "appMode" | "miniAppLiffId">,
  origin?: string,
): string {
  const safeToken = encodeURIComponent(shareToken);
  if (session.appMode === "line_mini_app" && session.miniAppLiffId.trim().length > 0) {
    return `https://miniapp.line.me/${encodeURIComponent(session.miniAppLiffId.trim())}/share/${safeToken}`;
  }
  const baseOrigin =
    origin ?? (typeof window !== "undefined" ? window.location.origin : "");
  return `${baseOrigin}/share/${safeToken}`;
}

export async function sharePlanViaLineMiniApp(
  url: string,
  title: string,
  session: Pick<LineMiniAppState, "appMode" | "isInLineClient">,
): Promise<"shared" | "cancelled" | "unsupported"> {
  if (session.appMode !== "line_mini_app" || !session.isInLineClient) {
    return "unsupported";
  }
  const liffModule = await import("@line/liff");
  const liff = liffModule.default;
  if (!liff.isInClient() || !liff.isApiAvailable("shareTargetPicker")) {
    return "unsupported";
  }
  const result = await liff.shareTargetPicker([
    {
      type: "text",
      text: `間取りプラン「${title}」を共有しました。\n${url}`,
    },
  ]);
  return result ? "shared" : "cancelled";
}
