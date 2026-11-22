export const dailyFields = ["weightKg", "restingHr", "avgHr", "activeCalories", "calories", "proteinG", "carbsG", "fatG"] as const;
export type DailyValues = Partial<Record<(typeof dailyFields)[number], number>>;

export function readDailyDays(body: unknown): unknown {
  if (!body || typeof body !== "object" || Array.isArray(body)) return undefined;
  const input = body as Record<string, unknown>;
  if (input.source !== "apple-health-shortcut") return input.days;

  return [1, 2, 3].map((day) => Object.fromEntries(
    ["localDate", ...dailyFields].map((field) => {
      const value = input[`day${day}_${field}`];
      return [field, value === "null" ? null : value];
    }),
  ));
}

export function parseDaily(value: unknown): ({ localDate: string } & DailyValues) | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (typeof input.localDate !== "string") return null;
  const date = input.localDate.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const uk = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(date);
  const localDate = iso ? date : uk ? `${uk[3]}-${uk[2].padStart(2, "0")}-${uk[1].padStart(2, "0")}` : "";
  const parsed = new Date(`${localDate}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== localDate) return null;
  const result: { localDate: string } & DailyValues = { localDate };
  for (const field of dailyFields) {
    const raw = input[field];
    if (raw === undefined || raw === null || raw === "") continue;
    const match = typeof raw === "string" ? raw.replaceAll(",", "").match(/^\s*(-?\d+(?:\.\d+)?)(?:\s*[a-zA-Z/]+)?\s*$/) : null;
    if (typeof raw === "string") {
      const unit = raw.replaceAll(",", "").replace(/^\s*-?\d+(?:\.\d+)?\s*/, "").trim().toLowerCase();
      const allowed = field === "weightKg" ? ["", "kg"] : field === "restingHr" || field === "avgHr" ? ["", "count/min", "bpm"] : field === "activeCalories" || field === "calories" ? ["", "kcal", "cal"] : ["", "g"];
      if (!allowed.includes(unit)) return null;
    }
    const number = typeof raw === "number" ? raw : match ? Number(match[1]) : NaN;
    if (!Number.isFinite(number) || number < 0 || number > 1000000) return null;
    result[field] = number;
  }
  return result;
}
