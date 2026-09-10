import { readFile } from "node:fs/promises";
import path from "node:path";

let cachedWallpaper: Promise<string> | null = null;

export function getWallpaperBaseDataUrl() {
  if (!cachedWallpaper) {
    cachedWallpaper = readFile(
      path.join(process.cwd(), "assets", "wallpaper-base.png"),
    ).then((buffer) => `data:image/png;base64,${buffer.toString("base64")}`);
  }

  return cachedWallpaper;
}
