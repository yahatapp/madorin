import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCloudflareBindings, getDb } from "@/db";
import { floorPlans, users } from "@/db/schema";
import { verifyLineRequest } from "@/lib/auth/line-auth";
import { resolveMaxPlansPerUser } from "@/types/floor-plan";

const MAX_PLANS_ERROR_MARKER = "MAX_PLANS_PER_USER_EXCEEDED";

const cloneBodySchema = z.object({
  title: z.string().trim().min(1).max(60).optional(),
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
      error: `保存上限（${maxPlans}件）に達しています。既存の間取りを削除してからコピー保存してください。`,
    },
    { status: 409 },
  );
}

export async function POST(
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

  const body = await request.json().catch(() => ({}));
  const parsed = cloneBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "入力パラメータが不正です。" },
      { status: 400 },
    );
  }

  const sourceRows = await db
    .select({
      title: floorPlans.title,
      planDataJson: floorPlans.planDataJson,
    })
    .from(floorPlans)
    .where(and(eq(floorPlans.shareToken, token), eq(floorPlans.isShared, true)))
    .limit(1);

  if (sourceRows.length === 0) {
    return NextResponse.json(
      { error: "共有プランが見つからないか、共有がオフになっています。" },
      { status: 404 },
    );
  }

  const source = sourceRows[0];
  const rawTitle = parsed.data.title ?? `${source.title}（コピー）`;
  const title = rawTitle.length > 60 ? rawTitle.slice(0, 60) : rawTitle;
  const maxPlans = resolveMaxPlansPerUser(env.MAX_PLANS_PER_USER);
  const now = new Date().toISOString();
  const newPlanId = crypto.randomUUID();
  const newShareToken = crypto.randomUUID().replaceAll("-", "");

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
        ${newPlanId},
        ${auth.user.lineUserId},
        ${title},
        ${newShareToken},
        1,
        ${source.planDataJson},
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
      id: newPlanId,
      title,
      shareToken: newShareToken,
      isShared: true,
      createdAt: now,
      updatedAt: now,
    },
    { status: 201 },
  );
}
