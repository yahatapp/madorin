import { desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createDefaultFloorPlan } from "@/config/presets";
import { getCloudflareBindings, getDb } from "@/db";
import { floorPlans, users } from "@/db/schema";
import { verifyLineRequest } from "@/lib/auth/line-auth";
import { MAX_PLANS_PER_USER } from "@/types/floor-plan";

const createPlanSchema = z.object({
  title: z.string().trim().min(1).max(60).default("新しい間取り案"),
  isShared: z.boolean().optional().default(true),
  planData: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(request: Request) {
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

  const maxPlans = Number(env.MAX_PLANS_PER_USER ?? MAX_PLANS_PER_USER);
  const rows = await db
    .select({
      id: floorPlans.id,
      ownerLineUserId: floorPlans.ownerLineUserId,
      title: floorPlans.title,
      shareToken: floorPlans.shareToken,
      isShared: floorPlans.isShared,
      createdAt: floorPlans.createdAt,
      updatedAt: floorPlans.updatedAt,
    })
    .from(floorPlans)
    .where(eq(floorPlans.ownerLineUserId, auth.user.lineUserId))
    .orderBy(desc(floorPlans.updatedAt))
    .limit(maxPlans);

  return NextResponse.json({
    user: auth.user,
    maxPlans,
    plans: rows,
  });
}

export async function POST(request: Request) {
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

  const body = await request.json().catch(() => ({}));
  const parsed = createPlanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "入力パラメータが不正です。", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const maxPlans = Number(env.MAX_PLANS_PER_USER ?? MAX_PLANS_PER_USER);
  const countRows = await db
    .select({ count: sql<number>`count(*)` })
    .from(floorPlans)
    .where(eq(floorPlans.ownerLineUserId, auth.user.lineUserId));

  const currentCount = Number(countRows[0]?.count ?? 0);
  if (currentCount >= maxPlans) {
    return NextResponse.json(
      {
        error: `保存上限（${maxPlans}件）に達しています。既存の間取りを削除または上書きしてください。`,
      },
      { status: 409 },
    );
  }

  const now = new Date().toISOString();
  await db
    .insert(users)
    .values({
      lineUserId: auth.user.lineUserId,
      displayName: auth.user.displayName,
      pictureUrl: auth.user.pictureUrl,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: users.lineUserId,
      set: {
        displayName: auth.user.displayName,
        pictureUrl: auth.user.pictureUrl,
        updatedAt: now,
      },
    });

  const planId = crypto.randomUUID();
  const shareToken = crypto.randomUUID().replaceAll("-", "");
  const planDocument = parsed.data.planData ?? createDefaultFloorPlan();

  await db.insert(floorPlans).values({
    id: planId,
    ownerLineUserId: auth.user.lineUserId,
    title: parsed.data.title,
    shareToken,
    isShared: parsed.data.isShared,
    planDataJson: JSON.stringify(planDocument),
    createdAt: now,
    updatedAt: now,
  });

  return NextResponse.json(
    {
      id: planId,
      title: parsed.data.title,
      shareToken,
      isShared: parsed.data.isShared,
      createdAt: now,
      updatedAt: now,
    },
    { status: 201 },
  );
}
