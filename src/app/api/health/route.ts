import { NextResponse } from "next/server";
import { getCloudflareBindings } from "@/db";
import { resolveMaxPlansPerUser } from "@/types/floor-plan";

export async function GET() {
  try {
    const env = await getCloudflareBindings();
    return NextResponse.json({
      ok: true,
      service: "madori-liff",
      hasDbBinding: Boolean(env.DB),
      mockMode: env.NEXT_PUBLIC_LIFF_MOCK === "true",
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
