/**
 * Ticks made on the phone widget arrive in the link that the widget opens:
 * `/?ticks=2026-12-28&done=mon-push,mon-pull&undone=mon-core`.
 * The widget holds no sign-in, so the signed-in planner applies and saves them.
 */
export const WIDGET_TICK_PARAMS = ["ticks", "done", "undone"] as const;

export type WidgetTicks = { weekStart: string; ticks: Record<string, boolean> };

export function parseWidgetTicks(
  search: string,
  validIds: ReadonlySet<string>,
): WidgetTicks | null {
  const params = new URLSearchParams(search);
  const weekStart = params.get("ticks");
  if (!weekStart || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) return null;

  const ids = (name: string) =>
    (params.get(name) ?? "").split(",").filter((id) => validIds.has(id));
  return {
    weekStart,
    ticks: Object.fromEntries([
      ...ids("undone").map((id) => [id, false] as const),
      ...ids("done").map((id) => [id, true] as const),
    ]),
  };
}

/** The same address without the widget's ticks, so a reload does not apply them again. */
export function withoutWidgetTicks(href: string) {
  const url = new URL(href);
  for (const name of WIDGET_TICK_PARAMS) url.searchParams.delete(name);
  return `${url.pathname}${url.search}${url.hash}`;
}
