import { NextResponse } from "next/server";
import { getCloudflareBindings } from "@/db";
import type { AppRuntimeMode } from "@/types/cloudflare";
import { resolveMaxPlansPerUser } from "@/types/floor-plan";

export const PREVIEW_USER_ID = "web-preview-user";
export const PREVIEW_DISPLAY_NAME = "Webプレビュー";

export function resolveAppRuntimeMode(env: CloudflareEnv): AppRuntimeMode {
  if (env.APP_RUNTIME_MODE === "line_mini_app") {
    return "line_mini_app";
  }
  if (env.APP_RUNTIME_MODE === "web_preview") {
    return "web_preview";
  }
  return env.NEXT_PUBLIC_LIFF_MOCK === "true" ? "web_preview" : "line_mini_app";
}

export async function GET() {
  const env = await getCloudflareBindings();
  const appMode = resolveAppRuntimeMode(env);

  return NextResponse.json(
    {
      appMode,
      isWebPreview: appMode === "web_preview",
      miniAppLiffId: env.LINE_MINI_APP_LIFF_ID || env.NEXT_PUBLIC_LIFF_ID || "",
      maxPlansPerUser: resolveMaxPlansPerUser(env.MAX_PLANS_PER_USER),
      previewUserId: PREVIEW_USER_ID,
      previewDisplayName: PREVIEW_DISPLAY_NAME,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
