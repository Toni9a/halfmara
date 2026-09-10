import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDatabaseSchema, getDb } from "@/db";
import { users } from "@/db/schema";
import {
  createUserSession,
  isValidName,
  isValidPin,
  normalizeName,
  verifyPin,
} from "@/lib/auth";

export const runtime = "nodejs";

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export async function POST(request: Request) {
  const body = await readCredentials(request);
  if (!body) return invalidCredentials();

  await ensureDatabaseSchema();

  const [user] = await getDb()
    .select()
    .from(users)
    .where(eq(users.normalizedName, normalizeName(body.name)))
    .limit(1);

  if (!user) {
    await verifyPin(body.pin, await dummyPinHash());
    return invalidCredentials();
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return NextResponse.json(
      { error: "Too many attempts. Try again in 15 minutes." },
      { status: 429 },
    );
  }

  if (!(await verifyPin(body.pin, user.pinHash))) {
    const nextAttempts = user.failedAttempts + 1;
    const shouldLock = nextAttempts >= MAX_ATTEMPTS;

    await getDb()
      .update(users)
      .set({
        failedAttempts: shouldLock ? 0 : nextAttempts,
        lockedUntil: shouldLock
          ? new Date(Date.now() + LOCK_MINUTES * 60_000)
          : null,
      })
      .where(eq(users.id, user.id));

    return invalidCredentials();
  }

  await getDb()
    .update(users)
    .set({ failedAttempts: 0, lockedUntil: null })
    .where(eq(users.id, user.id));
  await createUserSession(user.id);

  return NextResponse.json({
    ok: true,
    user: { id: user.id, name: user.name },
  });
}

let dummyHash: Promise<string> | null = null;

async function dummyPinHash() {
  if (!dummyHash) {
    const { hashPin } = await import("@/lib/auth");
    dummyHash = hashPin("0000");
  }
  return dummyHash;
}

async function readCredentials(request: Request) {
  try {
    const input = (await request.json()) as { name?: unknown; pin?: unknown };
    if (
      typeof input.name !== "string" ||
      typeof input.pin !== "string" ||
      !isValidName(input.name) ||
      !isValidPin(input.pin)
    ) {
      return null;
    }
    return { name: input.name, pin: input.pin };
  } catch {
    return null;
  }
}

function invalidCredentials() {
  return NextResponse.json(
    { error: "Name or PIN is incorrect." },
    { status: 401 },
  );
}
