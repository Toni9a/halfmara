import { and, eq } from "drizzle-orm";
import { ensureDatabaseSchema, getDb } from "@/db";
import { weeklyProgress } from "@/db/schema";
import { authenticateHealthRequest } from "@/lib/health-auth";
import { getWallpaperDay } from "@/lib/wallpaper-agenda";
import { getWallpaperBackgroundDataUrl } from "@/lib/wallpaper-background-storage";
import { createWallpaperOverlayImage } from "@/lib/wallpaper-overlay-image";
import { getWeekKey } from "@/lib/week-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await authenticateHealthRequest(request);
  if (!identity) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const backgroundUrl = await getWallpaperBackgroundDataUrl(identity.userId);
  if (!backgroundUrl) {
    return Response.json(
      { error: "Choose a wallpaper background in the Shortcut first" },
      { status: 409 },
    );
  }

  const url = new URL(request.url);
  const date = new Date();
  if (url.searchParams.get("offset") === "-1") {
    date.setDate(date.getDate() - 1);
  }

  await ensureDatabaseSchema();
  const [progress] = await getDb()
    .select({ completed: weeklyProgress.completed })
    .from(weeklyProgress)
    .where(
      and(
        eq(weeklyProgress.userId, identity.userId),
        eq(weeklyProgress.weekStart, getWeekKey(date)),
      ),
    )
    .limit(1);

  return createWallpaperOverlayImage({
    day: getWallpaperDay(date),
    completed: progress?.completed ?? {},
    date,
    assetBaseUrl: url.origin,
    ownerName: identity.userName,
    backgroundUrl,
  });
}
