import { getPublicProfiles } from "@/lib/public-profile-data";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ profiles: await getPublicProfiles() }, {
    headers: { "Cache-Control": "no-store" },
  });
}
