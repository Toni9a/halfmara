/**
 * Records when each gym weight value was entered or last changed.
 * New or changed values get `now`; unchanged values keep their previous time;
 * cleared values lose theirs. Values saved before timestamps existed and left
 * unchanged stay untimed rather than being stamped with the wrong time.
 */
export function stampWeightLoggedAt(
  previousWeights: Record<string, string> | null | undefined,
  previousLoggedAt: Record<string, string> | null | undefined,
  nextWeights: Record<string, string>,
  now: Date,
): Record<string, string> {
  const stamped: Record<string, string> = {};
  const nowIso = now.toISOString();
  for (const [key, rawValue] of Object.entries(nextWeights)) {
    const value = rawValue.trim();
    if (value === "") continue;
    const previous = previousWeights?.[key]?.trim();
    if (previous === value) {
      const time = previousLoggedAt?.[key];
      if (time) stamped[key] = time;
    } else {
      stamped[key] = nowIso;
    }
  }
  return stamped;
}
