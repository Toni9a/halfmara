import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import {
  hasActiveChatgptDataToken,
  revokeChatgptDataTokens,
  rotateChatgptDataToken,
} from "@/lib/chatgpt-data-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const [enabled, connectorEnabled] = await Promise.all([
    hasActiveChatgptDataToken(user.id),
    hasActiveChatgptDataToken(user.id, "mcp"),
  ]);
  return NextResponse.json({ enabled, connectorEnabled });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  if (new URL(request.url).searchParams.get("purpose") === "mcp") {
    const token = await rotateChatgptDataToken(user.id, "mcp");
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
  const purpose = new URL(request.url).searchParams.get("purpose") === "mcp" ? "mcp" : "link";
  await revokeChatgptDataTokens(user.id, purpose);
  return NextResponse.json({ enabled: false });
}

function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
