import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDatabaseSchema, getDb } from "@/db";
import { healthWorkouts, weeklyProgress } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getPlannedSession } from "@/lib/health-workouts";
import { getWeekKeyFromLocalDate } from "@/lib/week-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid match update" }, { status: 400 });
  }

  const matchKey = (body as Record<string, unknown>).matchKey;
  if (matchKey !== null && typeof matchKey !== "string") {
    return NextResponse.json({ error: "Invalid match key" }, { status: 400 });
  }
  const session = matchKey === null ? null : getPlannedSession(matchKey);
  if (matchKey !== null && !session) {
    return NextResponse.json({ error: "Unknown planned session" }, { status: 400 });
  }

  await ensureDatabaseSchema();
  const db = getDb();
  const [workout] = await db
    .select({ id: healthWorkouts.id, localDate: healthWorkouts.localDate })
    .from(healthWorkouts)
    .where(and(eq(healthWorkouts.id, id), eq(healthWorkouts.userId, user.id)))
    .limit(1);
  if (!workout) return NextResponse.json({ error: "Workout not found" }, { status: 404 });

  const now = new Date();
  await db
    .update(healthWorkouts)
    .set({
      matchStatus: session ? "matched" : "needs_confirmation",
      matchKey: session?.key ?? null,
      matchedTaskIds: session?.taskIds ?? [],
      matchConfidence: session ? 100 : 0,
      matchReason: session ? "Confirmed manually" : "Match removed manually",
      updatedAt: now,
    })
    .where(and(eq(healthWorkouts.id, id), eq(healthWorkouts.userId, user.id)));

  if (session) {
    const weekStart = getWeekKeyFromLocalDate(workout.localDate);
    const [progress] = await db
      .select()
      .from(weeklyProgress)
      .where(
        and(
          eq(weeklyProgress.userId, user.id),
          eq(weeklyProgress.weekStart, weekStart),
        ),
      )
      .limit(1);
    const completed = { ...(progress?.completed ?? {}) };
    for (const taskId of session.taskIds) completed[taskId] = true;
    await db
      .insert(weeklyProgress)
      .values({
        userId: user.id,
        weekStart,
        completed,
        notes: progress?.notes ?? {},
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [weeklyProgress.userId, weeklyProgress.weekStart],
        set: { completed, updatedAt: now },
      });
  }

  return NextResponse.json({
    ok: true,
    matchKey: session?.key ?? null,
    matchedTaskIds: session?.taskIds ?? [],
    updatedAt: now.getTime(),
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const { id } = await context.params;
  await ensureDatabaseSchema();

  const deleted = await getDb()
    .delete(healthWorkouts)
    .where(and(eq(healthWorkouts.id, id), eq(healthWorkouts.userId, user.id)))
    .returning({ id: healthWorkouts.id });

  if (deleted.length === 0) {
    return NextResponse.json({ error: "Workout not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
