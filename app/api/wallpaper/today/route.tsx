import { and, eq } from "drizzle-orm";
import { ensureDatabaseSchema, getDb } from "@/db";
import { weeklyProgress } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getWallpaperDay } from "@/lib/wallpaper-agenda";
import { createWallpaperImage } from "@/lib/wallpaper-image";
import { getWeekKey } from "@/lib/week-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json(
      {
        error: "Unauthorized",
        message:
          "Open this URL in the browser where you are signed in. A Shortcut access token is the next production step.",
      },
      { status: 401 },
    );
  }

  await ensureDatabaseSchema();
  const date = new Date();
  const [progress] = await getDb()
    .select({ completed: weeklyProgress.completed })
    .from(weeklyProgress)
    .where(
      and(
        eq(weeklyProgress.userId, user.id),
        eq(weeklyProgress.weekStart, getWeekKey(date)),
      ),
    )
    .limit(1);

  return createWallpaperImage({
    day: getWallpaperDay(date),
    completed: progress?.completed ?? {},
    date,
    ownerName: user.name,
  });
}
