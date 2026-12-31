import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  hasActiveChatgptDataToken,
  revokeChatgptDataTokens,
  rotateChatgptDataToken,
  type TokenPurpose,
} from "@/lib/chatgpt-data-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const [enabled, connectorEnabled, gymLogEnabled] = await Promise.all([
    hasActiveChatgptDataToken(user.id),
    hasActiveChatgptDataToken(user.id, "mcp"),
    hasActiveChatgptDataToken(user.id, "log"),
  ]);
  return NextResponse.json({ enabled, connectorEnabled, gymLogEnabled });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const purpose = readPurpose(request);
  if (purpose !== "link") {
    const token = await rotateChatgptDataToken(user.id, purpose);
    return NextResponse.json({ token }, { headers: { "Cache-Control": "no-store" } });
  }
  const token = await rotateChatgptDataToken(user.id);
  return NextResponse.json({
    enabled: true,
    path: `/api/chatgpt-data/${token}`,
  });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  await revokeChatgptDataTokens(user.id, readPurpose(request));
  return NextResponse.json({ enabled: false });
}

function readPurpose(request: Request): TokenPurpose {
  const purpose = new URL(request.url).searchParams.get("purpose");
  return purpose === "mcp" || purpose === "log" ? purpose : "link";
}

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
