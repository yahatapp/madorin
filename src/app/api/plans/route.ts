import { desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createDefaultFloorPlan } from "@/config/presets";
import { getCloudflareBindings, getDb } from "@/db";
import { floorPlans, users } from "@/db/schema";
import { verifyLineRequest } from "@/lib/auth/line-auth";
import { normalizeFloorPlanDocument } from "@/lib/plan-schema";
import { resolveMaxPlansPerUser } from "@/types/floor-plan";

const MAX_PLANS_ERROR_MARKER = "MAX_PLANS_PER_USER_EXCEEDED";

const createPlanSchema = z.object({
  title: z.string().trim().min(1).max(60).default("新しい間取り案"),
  isShared: z.boolean().optional().default(true),
  planData: z.record(z.string(), z.unknown()).optional(),
});

function isMaxPlansTriggerError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  if (error.message.includes(MAX_PLANS_ERROR_MARKER)) {
    return true;
  }
  const cause = (error as { cause?: unknown }).cause;
  return cause instanceof Error && cause.message.includes(MAX_PLANS_ERROR_MARKER);
}

function maxPlansExceededResponse(maxPlans: number) {
  return NextResponse.json(
    {
      error: `保存上限（${maxPlans}件）に達しています。既存の間取りを削除または上書きしてください。`,
    },
    { status: 409 },
  );
}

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

  const maxPlans = resolveMaxPlansPerUser(env.MAX_PLANS_PER_USER);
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
    .orderBy(desc(floorPlans.updatedAt));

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

  const maxPlans = resolveMaxPlansPerUser(env.MAX_PLANS_PER_USER);
  const now = new Date().toISOString();
  const planId = crypto.randomUUID();
  const shareToken = crypto.randomUUID().replaceAll("-", "");
  const planDocument = parsed.data.planData
    ? normalizeFloorPlanDocument(parsed.data.planData)
    : createDefaultFloorPlan();

  const upsertUserQuery = db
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

  const conditionalInsertQuery = db
    .insert(floorPlans)
    .select(
      sql`select
        ${planId},
        ${auth.user.lineUserId},
        ${parsed.data.title},
        ${shareToken},
        ${parsed.data.isShared ? 1 : 0},
        ${JSON.stringify(planDocument)},
        ${now},
        ${now}
      where (
        select count(*)
        from ${floorPlans}
        where ${floorPlans.ownerLineUserId} = ${auth.user.lineUserId}
      ) < ${maxPlans}`,
    )
    .returning({ id: floorPlans.id });

  let insertedRows: Array<{ id: string }>;
  try {
    const [, rows] = await db.batch([upsertUserQuery, conditionalInsertQuery]);
    insertedRows = rows;
  } catch (error) {
    if (isMaxPlansTriggerError(error)) {
      return maxPlansExceededResponse(maxPlans);
    }
    throw error;
  }

  if (insertedRows.length === 0) {
    return maxPlansExceededResponse(maxPlans);
  }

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
