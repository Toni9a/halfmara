import { readChatgptData } from "@/lib/chatgpt-data-request";
import { readBearerToken } from "@/lib/health-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return readChatgptData(request, readBearerToken(request) ?? "");
}
