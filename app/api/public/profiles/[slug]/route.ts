import { getPublicProfile } from "@/lib/public-profile-data";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { slug } = await params;
  const profile = await getPublicProfile(slug);
  if (!profile) {
    return Response.json({ error: "Profile not found" }, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return Response.json(profile, { headers: { "Cache-Control": "no-store" } });
}
