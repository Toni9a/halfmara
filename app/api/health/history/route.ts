import { createHash, randomUUID } from "node:crypto";
import { and, eq, getTableColumns, gte, lte, sql } from "drizzle-orm";
import { ensureDatabaseSchema, getDb } from "@/db";
import { healthDaily, healthWorkouts } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { authenticateArchiveToken } from "@/lib/archive-token";
import { dailyFields, parseDaily } from "@/lib/health-daily";
import { isHealthWorkoutInput, type HealthWorkoutInput } from "@/lib/health-workouts";

type ArchiveWorkout = HealthWorkoutInput & {
  id: string;
  title?: string;
  movingSeconds?: number;
  splits?: Array<Record<string, number | null>>;
};

export const runtime = "nodejs";

export async function POST(request: Request) {
  const tokenUser = await authenticateArchiveToken(request);
  if (tokenUser === "invalid") return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!tokenUser && request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Open the import page in The Full Week." }, { status: 403 });
  }
  const user = tokenUser ?? await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to The Full Week." }, { status: 401 });

  let input: unknown;
  try {
    const text = await request.text();
    if (text.length > 2_000_000) return invalid();
    input = JSON.parse(text);
  } catch {
    return invalid();
  }
  if (!input || typeof input !== "object") return invalid();
  const { days, workouts, replaceSplits = false } = input as Record<string, unknown>;
  if (typeof replaceSplits !== "boolean") return invalid();
  if (!Array.isArray(days) || days.length > 1_000 ||
    !Array.isArray(workouts) || workouts.length > 500 || days.length + workouts.length === 0) {
    return invalid();
  }

  const dayRows = [];
  const dates = new Set<string>();
  for (const day of days) {
    const parsed = parseDaily(day);
    if (!parsed || dates.has(parsed.localDate)) return invalid();
    dates.add(parsed.localDate);
    const bodyFat = day.bodyFatPercent;
    if (bodyFat != null && (typeof bodyFat !== "number" || !Number.isFinite(bodyFat) || bodyFat < 0 || bodyFat > 100)) {
      return invalid();
    }
    dayRows.push({
      ...parsed,
      userId: user.id,
      extra: bodyFat == null ? null : { bodyFatPercent: bodyFat },
    });
  }

  const workoutRows: ArchiveWorkout[] = [];
  const workoutIds = new Set<string>();
  for (const workout of workouts) {
    if (!isArchiveWorkout(workout) || workoutIds.has(workout.id)) return invalid();
    workoutIds.add(workout.id);
    workoutRows.push(workout);
  }

  await ensureDatabaseSchema();
  const db = getDb();
  const workoutDates = workoutRows.map(({ localDate }) => localDate).sort();
  const existing = workoutDates.length > 0 ? await db.select({
    clientId: healthWorkouts.clientWorkoutId,
    dedupeKey: healthWorkouts.dedupeKey,
    type: healthWorkouts.workoutType,
    startedAt: healthWorkouts.startedAt,
    duration: healthWorkouts.durationSeconds,
    distance: healthWorkouts.distanceMeters,
  }).from(healthWorkouts).where(and(
    eq(healthWorkouts.userId, user.id),
    gte(healthWorkouts.localDate, workoutDates[0]),
    lte(healthWorkouts.localDate, workoutDates[workoutDates.length - 1]),
  )) : [];

  const byClientId = new Map(existing.filter((row) => row.clientId).map((row) => [row.clientId, row]));
  // With replaceSplits, only runs already saved under the same ID are touched, and only their splits change.
  const candidates = replaceSplits
    ? workoutRows.filter((workout) => byClientId.has(workout.id) && workout.splits?.length)
    : workoutRows;
  const archivedWorkouts = candidates.filter((workout) => byClientId.has(workout.id) || !existing.some((row) =>
      workoutKind(row.type) === workoutKind(workout.workoutType) &&
      Math.abs(row.startedAt.getTime() - Date.parse(workout.startDate)) <= 120_000 &&
      Math.abs(row.duration - (workout.movingSeconds ?? workout.durationSeconds)) <= 300 &&
      (row.distance == null || workout.distanceMeters == null ||
        Math.abs(row.distance - workout.distanceMeters) <= 200)
  )).map((workout) => ({
    id: randomUUID(),
    userId: user.id,
    clientWorkoutId: workout.id,
    dedupeKey: byClientId.get(workout.id)?.dedupeKey ?? createHash("sha256").update(`archive:${workout.id}`).digest("hex"),
    workoutType: workout.workoutType,
    localDate: workout.localDate,
    startedAt: new Date(workout.startDate),
    endedAt: new Date(workout.endDate),
    durationSeconds: Math.round(workout.durationSeconds),
    distanceMeters: rounded(workout.distanceMeters),
    activeCalories: rounded(workout.activeCalories),
    sourceApp: workout.sourceApp,
    averageHeartRate: rounded(workout.averageHeartRate),
    maximumHeartRate: rounded(workout.maximumHeartRate),
    privateArchive: true,
    matchStatus: "archived",
    matchReason: "Historical import",
    rawPayload: { title: workout.title, movingSeconds: workout.movingSeconds, splits: workout.splits },
  }));

  const columns = getTableColumns(healthDaily);
  const fillBlankValues = Object.fromEntries(dailyFields.map((field) => {
    const column = columns[field];
    return [field, sql`coalesce(${column}, excluded.${sql.identifier(column.name)})`];
  }));
  const extra = sql`nullif(coalesce(excluded.extra, '{}'::jsonb) || coalesce(${healthDaily.extra}, '{}'::jsonb), '{}'::jsonb)`;
  const writeDays = dayRows.length > 0 ? db.insert(healthDaily).values(dayRows).onConflictDoUpdate({
    target: [healthDaily.userId, healthDaily.localDate],
    set: { ...fillBlankValues, extra, updatedAt: new Date() },
    setWhere: sql`(${sql.join(dailyFields.map((field) => {
      const column = columns[field];
      return sql`${column} is null and excluded.${sql.identifier(column.name)} is not null`;
    }), sql` or `)}) or ${healthDaily.extra} is distinct from ${extra}`,
  }).returning({ date: healthDaily.localDate }) : null;
  const mergedPayload = replaceSplits
    ? sql`${healthWorkouts.rawPayload} || jsonb_build_object('splits', excluded.raw_payload->'splits')`
    : sql`excluded.raw_payload || ${healthWorkouts.rawPayload}`;
  const writeWorkouts = archivedWorkouts.length > 0 ? db.insert(healthWorkouts)
    .values(archivedWorkouts)
    .onConflictDoUpdate({
      target: [healthWorkouts.userId, healthWorkouts.dedupeKey],
      set: { rawPayload: mergedPayload },
      setWhere: sql`${healthWorkouts.rawPayload} is distinct from ${mergedPayload}`,
    })
    .returning({ clientId: healthWorkouts.clientWorkoutId }) : null;

  const [changedDays, changedWorkouts] = writeDays && writeWorkouts
    ? await db.batch([writeDays, writeWorkouts])
    : [writeDays ? await writeDays : [], writeWorkouts ? await writeWorkouts : []];
  const enrichedWorkouts = changedWorkouts.filter(({ clientId }) => byClientId.has(clientId)).length;
  return Response.json({
    affectedDays: changedDays.length,
    importedWorkouts: changedWorkouts.length - enrichedWorkouts,
    enrichedWorkouts,
    skippedWorkouts: workoutRows.length - changedWorkouts.length,
  }, { headers: { "Cache-Control": "no-store" } });
}

function invalid() {
  return Response.json({ error: "The archive contains an invalid date, measurement or workout." }, { status: 400 });
}

function isArchiveWorkout(value: unknown): value is ArchiveWorkout {
  if (!isHealthWorkoutInput(value) || !value.id?.startsWith("strava:") ||
    !parseDaily({ localDate: value.localDate }) || Date.parse(value.endDate) < Date.parse(value.startDate)) return false;
  const row = value as ArchiveWorkout;
  const fields = new Set(["distanceKm", "movingSeconds", "paceSecondsPerKm", "averageHeartRate", "maximumHeartRate", "elevationGainMeters"]);
  return (row.title === undefined || (typeof row.title === "string" && row.title.length <= 200)) &&
    (row.movingSeconds === undefined || finiteNonnegative(row.movingSeconds)) &&
    (row.splits === undefined || (Array.isArray(row.splits) && row.splits.length <= 400 &&
      row.splits.every((split) => split && typeof split === "object" && !Array.isArray(split) &&
        Object.entries(split).every(([key, metric]) => fields.has(key) &&
          (metric === null || finiteNonnegative(metric) ||
            (key === "elevationGainMeters" && typeof metric === "number" && Number.isFinite(metric) && Math.abs(metric) < 10_000))))));
}

function finiteNonnegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value < 10_000_000;
}

function workoutKind(value: string) {
  if (/run/i.test(value)) return "run";
  if (/football|soccer/i.test(value)) return "football";
  return value.toLowerCase().trim();
}

function rounded(value: number | null | undefined) {
  return value == null ? null : Math.round(value);
}
