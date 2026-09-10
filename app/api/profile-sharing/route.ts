import { and, eq, ne } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ensureDatabaseSchema, getDb } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser) return unauthorized();

  await ensureDatabaseSchema();
  const [profile] = await getDb()
    .select({ isPublic: users.isPublic, publicSlug: users.publicSlug })
    .from(users)
    .where(eq(users.id, currentUser.id))
    .limit(1);

  return NextResponse.json({
    isPublic: profile?.isPublic ?? false,
    publicSlug: profile?.publicSlug ?? null,
  });
}

export async function POST(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) return unauthorized();

  const body = await request.json().catch(() => null) as { isPublic?: unknown } | null;
  if (!body || typeof body.isPublic !== "boolean") {
    return NextResponse.json({ error: "Invalid sharing setting." }, { status: 400 });
  }

  await ensureDatabaseSchema();
  const db = getDb();
  const [existing] = await db
    .select({ publicSlug: users.publicSlug })
    .from(users)
    .where(eq(users.id, currentUser.id))
    .limit(1);

  let publicSlug = existing?.publicSlug ?? null;
  if (body.isPublic && !publicSlug) {
    const base = toPublicSlug(currentUser.name);
    const [conflict] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.publicSlug, base), ne(users.id, currentUser.id)))
      .limit(1);
    publicSlug = conflict ? `${base}-${currentUser.id.slice(0, 6)}` : base;
  }

  await db
    .update(users)
    .set({ isPublic: body.isPublic, publicSlug })
    .where(eq(users.id, currentUser.id));

  return NextResponse.json({ isPublic: body.isPublic, publicSlug });
}

function toPublicSlug(name: string) {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("en-GB")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 42);
  return slug.length >= 2 ? slug : "athlete";
}

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
