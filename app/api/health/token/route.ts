import { randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDatabaseSchema, getDb } from "@/db";
import { healthSyncTokens } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { hashHealthToken } from "@/lib/health-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  await ensureDatabaseSchema();

  const [token] = await getDb()
    .select({
      id: healthSyncTokens.id,
      label: healthSyncTokens.label,
      createdAt: healthSyncTokens.createdAt,
      lastUsedAt: healthSyncTokens.lastUsedAt,
    })
    .from(healthSyncTokens)
    .where(
      and(
        eq(healthSyncTokens.userId, user.id),
        isNull(healthSyncTokens.revokedAt),
      ),
    )
    .orderBy(desc(healthSyncTokens.createdAt))
    .limit(1);

  return NextResponse.json({
    connected: Boolean(token),
    token: token
      ? {
          id: token.id,
          label: token.label,
          createdAt: token.createdAt.toISOString(),
          lastUsedAt: token.lastUsedAt?.toISOString() ?? null,
        }
      : null,
  });
}

export async function POST() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  await ensureDatabaseSchema();

  await getDb()
    .update(healthSyncTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(healthSyncTokens.userId, user.id),
        isNull(healthSyncTokens.revokedAt),
      ),
    );

  const rawToken = randomBytes(32).toString("base64url");
  const id = randomUUID();
  await getDb().insert(healthSyncTokens).values({
    id,
    userId: user.id,
    tokenHash: hashHealthToken(rawToken),
  });

  return NextResponse.json({
    connected: true,
    token: rawToken,
    endpoint: "https://the-full-week.vercel.app/api/health/workouts",
    message: "Copy this token now. It cannot be shown again.",
  });
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  await ensureDatabaseSchema();

  await getDb()
    .update(healthSyncTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(healthSyncTokens.userId, user.id),
        isNull(healthSyncTokens.revokedAt),
      ),
    );

  return NextResponse.json({ ok: true });
}

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
