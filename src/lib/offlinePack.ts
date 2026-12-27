import type { LangCode } from "./config";
import type { ResourceRow, ResourceTranslationRow } from "./backend";

const OFFLINE_PACK_KEY = "firsthelp_offline_pack_v1";

export interface OfflineCountyPack {
  label: string;
  lang: LangCode;
  savedAt: string;
  resources: ResourceRow[];
  translations: ResourceTranslationRow[];
}

export function readOfflinePack(): OfflineCountyPack | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(OFFLINE_PACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineCountyPack;
    if (!parsed || !Array.isArray(parsed.resources)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeOfflinePack(pack: OfflineCountyPack): boolean {
  if (typeof window === "undefined") return false;
  try {
    // Keep offline pack compact (< 400 KB) so even low-storage phones save reliably
    const trimmed: OfflineCountyPack = {
      ...pack,
      resources: pack.resources.slice(0, 150),
      translations: pack.translations.slice(0, 300),
    };
    window.localStorage.setItem(OFFLINE_PACK_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    return false;
  }
}

export function clearOfflinePack(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(OFFLINE_PACK_KEY);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}
