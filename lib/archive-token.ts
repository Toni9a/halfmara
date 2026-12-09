import { createHash, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { ensureDatabaseSchema, getDb } from "@/db";
import { users } from "@/db/schema";
import { normalizeName } from "@/lib/auth";
import { readBearerToken } from "@/lib/health-auth";

/**
 * Laptop upload token for the private archive importer, separate from the
 * phone's health sync token so neither revokes the other.
 * Configure ARCHIVE_UPLOAD_TOKEN_SHA256 (hex sha256 of the raw token) and
 * ARCHIVE_UPLOAD_USER (account name). Revoke by removing either and redeploying.
 * Returns null when no bearer token is sent, "invalid" when one is sent but
 * does not match, or the account it belongs to.
 */
export async function authenticateArchiveToken(request: Request) {
  if (!request.headers.get("authorization")) return null;
  const token = readBearerToken(request);
  const expected = process.env.ARCHIVE_UPLOAD_TOKEN_SHA256?.trim().toLowerCase();
  const userName = process.env.ARCHIVE_UPLOAD_USER?.trim();
  if (!token || !expected || !/^[0-9a-f]{64}$/.test(expected) || !userName) return "invalid" as const;
  const actual = createHash("sha256").update(token).digest();
  if (!timingSafeEqual(actual, Buffer.from(expected, "hex"))) return "invalid" as const;
  await ensureDatabaseSchema();
  const [user] = await getDb()
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(eq(users.normalizedName, normalizeName(userName)))
    .limit(1);
  return user ?? ("invalid" as const);
}
