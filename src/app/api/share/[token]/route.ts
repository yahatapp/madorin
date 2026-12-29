import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getCloudflareBindings, getDb } from "@/db";
import { floorPlans, users } from "@/db/schema";
import { verifyLineRequest } from "@/lib/auth/line-auth";
import { normalizeFloorPlanDocument } from "@/lib/plan-schema";

function parsePlanJson(raw: string) {
  try {
    return normalizeFloorPlanDocument(JSON.parse(raw));
  } catch {
    return normalizeFloorPlanDocument(null);
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const env = await getCloudflareBindings();
  const db = await getDb();
  const auth = await verifyLineRequest(request, env, db);

  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  if (!db) {
    return NextResponse.json(
      { error: "Cloudflare D1 バインディング (DB) が構成されていません。" },
      { status: 503 },
    );
  }

  const rows = await db
    .select({
      id: floorPlans.id,
      ownerLineUserId: floorPlans.ownerLineUserId,
      title: floorPlans.title,
      shareToken: floorPlans.shareToken,
      isShared: floorPlans.isShared,
      planDataJson: floorPlans.planDataJson,
      updatedAt: floorPlans.updatedAt,
      ownerDisplayName: users.displayName,
    })
    .from(floorPlans)
    .leftJoin(users, eq(floorPlans.ownerLineUserId, users.lineUserId))
    .where(and(eq(floorPlans.shareToken, token), eq(floorPlans.isShared, true)))
    .limit(1);

  if (rows.length === 0) {
    return NextResponse.json(
      { error: "共有プランが見つからないか、共有がオフになっています。" },
      { status: 404 },
    );
  }

  const row = rows[0];
  return NextResponse.json({
    id: row.id,
    title: row.title,
    shareToken: row.shareToken,
    ownerDisplayName: row.ownerDisplayName ?? "LINEユーザー",
    isOwner: row.ownerLineUserId === auth.user.lineUserId,
    planData: parsePlanJson(row.planDataJson),
    updatedAt: row.updatedAt,
  });
}
