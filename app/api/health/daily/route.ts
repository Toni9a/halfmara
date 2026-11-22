import { healthDaily } from "@/db/schema";
import { getDb } from "@/db";
import { authenticateHealthRequest } from "@/lib/health-auth";
import { dailyFields, parseDaily, readDailyDays } from "@/lib/health-daily";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const identity = await authenticateHealthRequest(request);
  if (!identity) return Response.json({ error: "Unauthorized" }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return rejectUpload("Invalid JSON");
  }
  const days = readDailyDays(body);
  if (!Array.isArray(days) || days.length < 1 || days.length > 31) {
    return rejectUpload("Provide 1 to 31 days");
  }
  const valid = [];
  for (const day of days) {
    const parsed = parseDaily(day);
    if (!parsed) {
      const date = parseDaily({ localDate: day?.localDate });
      if (!date) return rejectUpload("Invalid localDate");
      const fields = dailyFields.filter((field) => !parseDaily({ ...date, [field]: day[field] }));
      return rejectUpload(`Invalid measurement: ${fields.join(", ")}`);
    }
    valid.push(parsed);
  }
  if (new Set(valid.map((day) => day.localDate)).size !== valid.length) {
    return rejectUpload("Duplicate dates in request");
  }
  const db = getDb();
  for (const day of valid) {
    const set = Object.fromEntries(dailyFields.filter((field) => day[field] !== undefined).map((field) => [field, day[field]]));
    await db.insert(healthDaily).values({ userId: identity.userId, ...day }).onConflictDoUpdate({
      target: [healthDaily.userId, healthDaily.localDate], set: { ...set, updatedAt: new Date() },
    });
  }
  return Response.json({ ok: true, processed: valid.length }, { headers: { "Cache-Control": "no-store" } });
}

function rejectUpload(error: string) {
  console.warn("Health upload rejected:", error);
  return Response.json({ error }, { status: 400, headers: { "Cache-Control": "no-store" } });
}
