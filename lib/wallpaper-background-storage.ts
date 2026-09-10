import { get, put } from "@vercel/blob";

const MAX_BACKGROUND_BYTES = 4 * 1024 * 1024;

function backgroundPath(userId: string) {
  return `wallpaper-backgrounds/${userId.replace(/[^a-zA-Z0-9_-]/g, "_")}.jpg`;
}

export async function saveWallpaperBackground(userId: string, image: Buffer) {
  if (!image.length || image.length > MAX_BACKGROUND_BYTES) {
    throw new Error("Wallpaper background must be between 1 byte and 4 MB");
  }

  if (image[0] !== 0xff || image[1] !== 0xd8) {
    throw new Error("Wallpaper background must be a JPEG image");
  }

  await put(backgroundPath(userId), image, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60,
    contentType: "image/jpeg",
  });
}

export async function getWallpaperBackgroundDataUrl(userId: string) {
  const result = await get(backgroundPath(userId), {
    access: "private",
    useCache: false,
  });

  if (!result || result.statusCode !== 200) {
    return null;
  }

  const bytes = Buffer.from(await new Response(result.stream).arrayBuffer());
  return `data:${result.blob.contentType};base64,${bytes.toString("base64")}`;
}
