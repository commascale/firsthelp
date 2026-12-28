const AREA_PREF_KEY = "firsthelp_area_v1";

export interface SavedAreaPreference {
  states: string[];
  counties: string[];
  cities: string[];
}

export function readAreaPreference(): SavedAreaPreference | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AREA_PREF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedAreaPreference>;
    const states = Array.isArray(parsed.states) ? parsed.states.filter((s) => typeof s === "string") : [];
    const counties = Array.isArray(parsed.counties) ? parsed.counties.filter((s) => typeof s === "string") : [];
    const cities = Array.isArray(parsed.cities) ? parsed.cities.filter((s) => typeof s === "string") : [];
    if (states.length === 0 && counties.length === 0 && cities.length === 0) return null;
    return { states, counties, cities };
  } catch {
    return null;
  }
}

export function writeAreaPreference(pref: SavedAreaPreference): void {
  if (typeof window === "undefined") return;
  try {
    if (pref.states.length === 0 && pref.counties.length === 0 && pref.cities.length === 0) {
      window.localStorage.removeItem(AREA_PREF_KEY);
      return;
    }
    window.localStorage.setItem(AREA_PREF_KEY, JSON.stringify(pref));
  } catch {
    // Ignore privacy-mode storage errors
  }
}

export function clearAreaPreference(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(AREA_PREF_KEY);
  } catch {
    // Ignore storage errors
  }
}
