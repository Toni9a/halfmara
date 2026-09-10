import { getWallpaperDay, getWallpaperDayByKey } from "@/lib/wallpaper-agenda";
import { getWallpaperBaseDataUrl } from "@/lib/wallpaper-base";
import { createWallpaperOverlayImage } from "@/lib/wallpaper-overlay-image";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const date = new Date();
  const day = getWallpaperDayByKey(url.searchParams.get("day")) ?? getWallpaperDay(date);
  const doneIds = new Set(
    (url.searchParams.get("done") ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );

  return createWallpaperOverlayImage({
    day,
    completed: Object.fromEntries(day.tasks.map((task) => [task.id, doneIds.has(task.id)])),
    date,
    assetBaseUrl: url.origin,
    backgroundUrl: await getWallpaperBaseDataUrl(),
  });
}
