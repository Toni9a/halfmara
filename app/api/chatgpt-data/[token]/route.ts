import { readChatgptData } from "@/lib/chatgpt-data-request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  return readChatgptData(request, (await params).token, true);
}
