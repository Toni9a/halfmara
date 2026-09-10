import { createWallpaperImage } from "@/lib/wallpaper-image";
import {
  getWallpaperDay,
  getWallpaperDayByKey,
} from "@/lib/wallpaper-agenda";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const date = parseDate(url.searchParams.get("date"));
  const day =
    getWallpaperDayByKey(url.searchParams.get("day"), date) ??
    getWallpaperDay(date);
  const doneIds = new Set(
    (url.searchParams.get("done") ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
  const completed = Object.fromEntries(
    day.tasks.map((task) => [task.id, doneIds.has(task.id)]),
  );

  return createWallpaperImage({
    day,
    completed,
    date,
    preview: true,
  });
}

function parseDate(value: string | null) {
  if (!value) return new Date();
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}
