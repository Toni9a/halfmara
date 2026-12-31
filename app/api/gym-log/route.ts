import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { weeklyProgress } from "@/db/schema";
import { authenticateChatgptDataToken } from "@/lib/chatgpt-data-access";
import { buildGymLogWeights, findGymLogTarget, getGymLogTargets, parseGymLog } from "@/lib/gym-log";
import { readBearerToken } from "@/lib/health-auth";
import { getSetRepsKey, getSetWeightKey } from "@/lib/strength-progress";
import { getWeekKeyFromLocalDate } from "@/lib/week-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Adds gym sets with a gym log key. It never changes or removes a set that is already saved. */
export async function POST(request: Request) {
  const identity = await authenticateChatgptDataToken(readBearerToken(request) ?? "", "log");
  if (!identity) return json({ error: "Not found" }, 404);

  const text = await request.text();
  if (text.length > 4_000) return json({ error: "Request is too large." }, 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const input = parseGymLog(body);
  if ("error" in input) return json(input, 400);

  const db = getDb();
  const weekStart = getWeekKeyFromLocalDate(input.date);
  const rowFilter = and(eq(weeklyProgress.userId, identity.userId), eq(weeklyProgress.weekStart, weekStart));
  const [progress] = await db.select().from(weeklyProgress).where(rowFilter).limit(1);

  const targets = getGymLogTargets(
    weekStart,
    progress?.exerciseSelections ?? {},
    progress?.additionalExercises ?? {},
    progress?.routineOverrides,
  );
  const found = findGymLogTarget(targets, input.exercise, input.date);
  if ("choices" in found) {
    return json({
      error: "That name does not match exactly one exercise. Nothing was saved.",
      choices: found.choices.map(({ id, name, day }) => ({ id, name, day })),
    }, 409);
  }
  const { target } = found;
  const built = buildGymLogWeights(target, input);
  if ("error" in built) return json(built, 400);

  const now = new Date();
  const added = JSON.stringify(built.weights);
  const stamps = JSON.stringify(Object.fromEntries(Object.keys(built.weights).map((key) => [key, now.toISOString()])));
  // One statement, so nothing saved in between can be overwritten.
  const saved = await db
    .insert(weeklyProgress)
    .values({
      userId: identity.userId,
      weekStart,
      weights: built.weights,
      weightLoggedAt: JSON.parse(stamps) as Record<string, string>,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [weeklyProgress.userId, weeklyProgress.weekStart],
      set: {
        weights: sql`${weeklyProgress.weights} || ${added}::jsonb`,
        weightLoggedAt: sql`${weeklyProgress.weightLoggedAt} || ${stamps}::jsonb`,
        updatedAt: sql`greatest(${weeklyProgress.updatedAt}, ${now.toISOString()}::timestamptz)`,
      },
      setWhere: sql`not exists (
        select 1 from jsonb_each_text(${weeklyProgress.weights}) as saved(key, value)
        where ${added}::jsonb ? saved.key and trim(saved.value) <> ''
      )`,
    })
    .returning({ weights: weeklyProgress.weights });

  const [current] = saved.length > 0
    ? saved
    : await db.select({ weights: weeklyProgress.weights }).from(weeklyProgress).where(rowFilter).limit(1);
  const result = {
    exercise: target.name,
    id: target.id,
    day: target.day,
    weekStart,
    sets: readSets(current?.weights ?? {}, target.weightKey, target.metric),
  };
  if (saved.length === 0) {
    return json({ error: "One or more of those sets is already logged. Nothing was changed.", ...result }, 409);
  }
  const hidden = built.setNumbers.filter((setNumber) => setNumber > target.plannedSets);
  return json({
    ok: true,
    added: built.setNumbers,
    ...result,
    ...(hidden.length > 0 ? { note: `The page only shows ${target.plannedSets} sets for this exercise, so sets ${hidden.join(", ")} are saved but not shown there.` } : {}),
  });
}

function readSets(weights: Record<string, string>, weightKey: string, metric: "kg" | "reps") {
  return Array.from({ length: 6 }, (_, index) => index + 1).flatMap((setNumber): Array<{ setNumber: number; kg?: number; reps?: number }> => {
    const key = getSetWeightKey(weightKey, setNumber);
    const value = weights[key]?.trim();
    if (!value) return [];
    if (metric === "reps") return [{ setNumber, reps: Number(value) }];
    const reps = weights[getSetRepsKey(key)]?.trim();
    return [{ setNumber, kg: Number(value), ...(reps ? { reps: Number(reps) } : {}) }];
  });
}

function json(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers: { "cache-control": "private, no-store, max-age=0" } });
}
