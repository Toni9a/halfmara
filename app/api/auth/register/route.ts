import { NextResponse } from "next/server";
import {
  cleanName,
  createUserSession,
  hashPin,
  isValidName,
  isValidPin,
  newUserId,
  normalizeName,
} from "@/lib/auth";
import { ensureDatabaseSchema, getDb } from "@/db";
import { users } from "@/db/schema";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readCredentials(request);
  if (!body) {
    return NextResponse.json(
      { error: "Enter a name and a four-digit PIN." },
      { status: 400 },
    );
  }

  await ensureDatabaseSchema();

  const id = newUserId();
  const name = cleanName(body.name);

  try {
    await getDb().insert(users).values({
      id,
      name,
      normalizedName: normalizeName(name),
      pinHash: await hashPin(body.pin),
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return NextResponse.json(
        { error: "That name is already registered. Try logging in." },
        { status: 409 },
      );
    }
    throw error;
  }

  await createUserSession(id);
  return NextResponse.json({ ok: true, user: { id, name } }, { status: 201 });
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

function isUniqueViolation(error: unknown) {
  return (
    error !== null &&
    error !== undefined &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "23505"
  );
}
