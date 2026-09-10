import { authenticateHealthRequest } from "@/lib/health-auth";
import { saveWallpaperBackground } from "@/lib/wallpaper-background-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const identity = await authenticateHealthRequest(request);
  if (!identity) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { imageBase64?: unknown };
    if (typeof body.imageBase64 !== "string") {
      return Response.json({ error: "imageBase64 is required" }, { status: 400 });
    }

    const image = Buffer.from(body.imageBase64, "base64");
    await saveWallpaperBackground(identity.userId, image);
    return Response.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to save background";
    return Response.json({ error: message }, { status: 400 });
  }
}
