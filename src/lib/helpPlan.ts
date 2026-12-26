const HELP_PLAN_KEY = "firsthelp_saved_plan_v1";

export function readHelpPlanIds(): number[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HELP_PLAN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n > 0);
  } catch {
    return [];
  }
}

export function writeHelpPlanIds(ids: number[]): void {
  if (typeof window === "undefined") return;
  try {
    const unique = Array.from(new Set(ids)).filter((n) => Number.isInteger(n) && n > 0);
    window.localStorage.setItem(HELP_PLAN_KEY, JSON.stringify(unique));
  } catch {
    // Ignore private browsing quota errors
  }
}

export function clearHelpPlanIds(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(HELP_PLAN_KEY);
  } catch {
    // Ignore
  }
}
