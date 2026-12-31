import { NextResponse } from "next/server";
import { authenticateChatgptDataToken } from "@/lib/chatgpt-data-access";
import {
  buildChatgptDataExport,
  type ChatgptDataFilters,
} from "@/lib/chatgpt-data-export";

const SECTIONS = new Set<ChatgptDataFilters["section"]>([
  "all",
  "summary",
  "strength",
  "runs",
  "workouts",
  "weeks",
  "health",
  "food",
]);

export async function readChatgptData(request: Request, token: string, viaLink = false) {
  const identity = await authenticateChatgptDataToken(token, viaLink ? "link" : undefined);
  if (!identity || identity.purpose === "log") return notFound();

  const url = new URL(request.url);
  const parsed = parseFilters(url.searchParams);
  if ("error" in parsed) {
    return json({ error: parsed.error }, 400);
  }

  const detailed = identity.purpose === "mcp";
  if (parsed.section === "workouts" && !detailed) return notFound();
  const data = await buildChatgptDataExport(identity.userId, parsed, detailed);
  return data ? json(data) : notFound();
}

function parseFilters(params: URLSearchParams): ChatgptDataFilters | { error: string } {
  const rawSection = params.get("section") ?? "all";
  if (!SECTIONS.has(rawSection as ChatgptDataFilters["section"])) {
    return { error: "section must be all, summary, strength, runs, workouts, weeks, health, or food" };
  }

  const from = params.get("from") || undefined;
  const to = params.get("to") || undefined;
  if ((from && !isDate(from)) || (to && !isDate(to))) {
    return { error: "from and to must use YYYY-MM-DD" };
  }
  if (from && to && from > to) {
    return { error: "from must be on or before to" };
  }

  const exercise = params.get("exercise")?.trim() || undefined;
  if (exercise && exercise.length > 100) {
    return { error: "exercise search is too long" };
  }

  const rawLimit = params.get("limit");
  const limit = rawLimit ? Number(rawLimit) : 200;
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
    return { error: "limit must be a whole number from 1 to 500" };
  }

  return {
    section: rawSection as ChatgptDataFilters["section"],
    from,
    to,
    exercise,
    limit,
  };
}

function isDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function json(value: unknown, status = 200) {
  return NextResponse.json(value, {
    status,
    headers: {
      "cache-control": "private, no-store, max-age=0",
      "x-robots-tag": "noindex, nofollow, noarchive",
      "referrer-policy": "no-referrer",
    },
  });
}

function notFound() {
  return json({ error: "Not found" }, 404);
}
