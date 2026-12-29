import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCloudflareBindings, getDb } from "@/db";
import { floorPlans } from "@/db/schema";
import { verifyLineRequest } from "@/lib/auth/line-auth";
import { normalizeFloorPlanDocument } from "@/lib/plan-schema";

const updatePlanSchema = z.object({
  title: z.string().trim().min(1).max(60).optional(),
  isShared: z.boolean().optional(),
  planData: z.record(z.string(), z.unknown()).optional(),
});

function parsePlanJson(raw: string) {
  try {
    return normalizeFloorPlanDocument(JSON.parse(raw));
  } catch {
    return normalizeFloorPlanDocument(null);
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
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
    .select()
    .from(floorPlans)
    .where(and(eq(floorPlans.id, id), eq(floorPlans.ownerLineUserId, auth.user.lineUserId)))
    .limit(1);

  if (rows.length === 0) {
    return NextResponse.json({ error: "間取りプランが見つかりません。" }, { status: 404 });
  }

  const row = rows[0];
  return NextResponse.json({
    id: row.id,
    ownerLineUserId: row.ownerLineUserId,
    title: row.title,
    shareToken: row.shareToken,
    isShared: row.isShared,
    planData: parsePlanJson(row.planDataJson),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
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
  const parsed = updatePlanSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "入力パラメータが不正です。", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const now = new Date().toISOString();
  const updateValues: Partial<typeof floorPlans.$inferInsert> = {
    updatedAt: now,
  };
  if (parsed.data.title !== undefined) {
    updateValues.title = parsed.data.title;
  }
  if (parsed.data.isShared !== undefined) {
    updateValues.isShared = parsed.data.isShared;
  }
  if (parsed.data.planData !== undefined) {
    updateValues.planDataJson = JSON.stringify(normalizeFloorPlanDocument(parsed.data.planData));
  }

  const updated = await db
    .update(floorPlans)
    .set(updateValues)
    .where(and(eq(floorPlans.id, id), eq(floorPlans.ownerLineUserId, auth.user.lineUserId)))
    .returning();

  if (updated.length === 0) {
    return NextResponse.json({ error: "間取りプランが見つかりません。" }, { status: 404 });
  }

  const row = updated[0];
  return NextResponse.json({
    id: row.id,
    ownerLineUserId: row.ownerLineUserId,
    title: row.title,
    shareToken: row.shareToken,
    isShared: row.isShared,
    planData: parsePlanJson(row.planDataJson),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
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

  const deleted = await db
    .delete(floorPlans)
    .where(and(eq(floorPlans.id, id), eq(floorPlans.ownerLineUserId, auth.user.lineUserId)))
    .returning({ id: floorPlans.id });

  if (deleted.length === 0) {
    return NextResponse.json({ error: "間取りプランが見つかりません。" }, { status: 404 });
  }

  return NextResponse.json({ deleted: true, id: deleted[0].id });
}
