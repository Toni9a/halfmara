import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { healthDaily } from "@/db/schema";
import { authenticateHealthRequest } from "@/lib/health-auth";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const identity = await authenticateHealthRequest(request);
  if (!identity) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const [status] = await getDb().select({ lastSyncedAt: sql<string | null>`max(${healthDaily.updatedAt})`, latestLocalDate: sql<string | null>`max(${healthDaily.localDate})` }).from(healthDaily).where(eq(healthDaily.userId, identity.userId));
  return Response.json(status, { headers: { "Cache-Control": "no-store" } });
}
