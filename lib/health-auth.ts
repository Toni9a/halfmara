import { createHash } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { ensureDatabaseSchema, getDb } from "@/db";
import { healthSyncTokens, users } from "@/db/schema";

export function hashHealthToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function readBearerToken(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const token = authorization.slice(7).trim();
  return token.length >= 32 && token.length <= 200 ? token : null;
}

export async function authenticateHealthRequest(request: Request) {
  const token = readBearerToken(request);
  if (!token) return null;

  await ensureDatabaseSchema();
  const [result] = await getDb()
    .select({
      tokenId: healthSyncTokens.id,
      userId: users.id,
      userName: users.name,
    })
    .from(healthSyncTokens)
    .innerJoin(users, eq(healthSyncTokens.userId, users.id))
    .where(
      and(
        eq(healthSyncTokens.tokenHash, hashHealthToken(token)),
        isNull(healthSyncTokens.revokedAt),
      ),
    )
    .limit(1);

  return result ?? null;
}
