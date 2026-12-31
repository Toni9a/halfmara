import "server-only";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { ensureDatabaseSchema, getDb } from "@/db";
import { chatgptDataTokens } from "@/db/schema";

/** "link" and "mcp" keys only read. A "log" key only adds gym sets and reads nothing else. */
export type TokenPurpose = "link" | "mcp" | "log";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function hasActiveChatgptDataToken(userId: string, purpose: TokenPurpose = "link") {
  await ensureDatabaseSchema();
  const [token] = await getDb()
    .select({ id: chatgptDataTokens.id })
    .from(chatgptDataTokens)
    .where(
      and(
        eq(chatgptDataTokens.userId, userId),
        eq(chatgptDataTokens.purpose, purpose),
        isNull(chatgptDataTokens.revokedAt),
      ),
    )
    .limit(1);
  return Boolean(token);
}

export async function rotateChatgptDataToken(userId: string, purpose: TokenPurpose = "link") {
  await ensureDatabaseSchema();
  const db = getDb();
  const now = new Date();
  const token = randomBytes(32).toString("base64url");

  await db.batch([
    db.update(chatgptDataTokens).set({ revokedAt: now }).where(
      and(
        eq(chatgptDataTokens.userId, userId),
        eq(chatgptDataTokens.purpose, purpose),
        isNull(chatgptDataTokens.revokedAt),
      ),
    ),
    db.insert(chatgptDataTokens).values({
      id: randomUUID(),
      userId,
      tokenHash: hashToken(token),
      purpose,
    }),
  ]);

  return token;
}

export async function revokeChatgptDataTokens(userId: string, purpose: TokenPurpose = "link") {
  await ensureDatabaseSchema();
  await getDb()
    .update(chatgptDataTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(chatgptDataTokens.userId, userId),
        eq(chatgptDataTokens.purpose, purpose),
        isNull(chatgptDataTokens.revokedAt),
      ),
    );
}

export async function authenticateChatgptDataToken(token: string, purpose?: TokenPurpose) {
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
  await ensureDatabaseSchema();
  const [match] = await getDb()
    .select({
      id: chatgptDataTokens.id,
      userId: chatgptDataTokens.userId,
      purpose: chatgptDataTokens.purpose,
    })
    .from(chatgptDataTokens)
    .where(
      and(
        eq(chatgptDataTokens.tokenHash, hashToken(token)),
        purpose ? eq(chatgptDataTokens.purpose, purpose) : undefined,
        isNull(chatgptDataTokens.revokedAt),
      ),
    )
    .orderBy(desc(chatgptDataTokens.createdAt))
    .limit(1);

  if (!match) return null;

  await getDb()
    .update(chatgptDataTokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(chatgptDataTokens.id, match.id));

  return match;
}
