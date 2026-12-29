import { NextResponse } from "next/server";
import { resolveAppRuntimeMode } from "@/app/api/runtime/route";
import { getCloudflareBindings } from "@/db";
import { resolveMaxPlansPerUser } from "@/types/floor-plan";

export async function GET() {
  try {
    const env = await getCloudflareBindings();
    const appRuntimeMode = resolveAppRuntimeMode(env);
    return NextResponse.json({
      ok: true,
      service: "madorin",
      hasDbBinding: Boolean(env.DB),
      appRuntimeMode,
      isWebPreview: appRuntimeMode === "web_preview",
      mockMode: appRuntimeMode === "web_preview",
      maxPlansPerUser: resolveMaxPlansPerUser(env.MAX_PLANS_PER_USER),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Health check failed",
      },
      { status: 500 },
    );
  }
}
