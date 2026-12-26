import type { LangCode } from "./config";
import type {
  HubBundle,
  ResourceRow,
  ResourceTranslationRow,
  StarterPathTranslationRow,
  UniversalSearchHit,
} from "./backend";

const SESSION_CACHE_KEY = "firsthelp_hub_bundle_v5";
const CACHE_TTL_MS = 5 * 60 * 1000;

export function readCachedBundle(): HubBundle | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; bundle: HubBundle };
    if (!parsed?.bundle?.resources) return null;
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS) return null;
    return parsed.bundle;
  } catch {
    return null;
  }
}

export function writeCachedBundle(bundle: HubBundle): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      SESSION_CACHE_KEY,
      JSON.stringify({ savedAt: Date.now(), bundle })
    );
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function clearCachedBundle(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_CACHE_KEY);
  } catch {
    // Ignore
  }
}

export interface HubSearchIndex {
  bundle: HubBundle;
  resourceCorpus: Map<number, string>;
  resourceZips: Map<number, string[]>;
  resourceTranslations: Map<number, ResourceTranslationRow[]>;
  pathCorpus: Map<number, string>;
  pathTranslations: Map<number, StarterPathTranslationRow[]>;
  municipalityCorpus: Map<number, string>;
}

/**
 * Precompute all lowercase multilingual corpora ONCE per bundle so every keystroke
 * runs in <1ms without rebuilding Maps or lowercasing 280 translation rows repeatedly.
 */
export function buildHubSearchIndex(bundle: HubBundle): HubSearchIndex {
  const resourceTranslations = new Map<number, ResourceTranslationRow[]>();
  for (const tr of bundle.translations) {
    const arr = resourceTranslations.get(tr.resource_id);
    if (arr) arr.push(tr);
    else resourceTranslations.set(tr.resource_id, [tr]);
  }

  const pathTranslations = new Map<number, StarterPathTranslationRow[]>();
  for (const pt of bundle.starter_path_translations) {
    const arr = pathTranslations.get(pt.starter_path_id);
    if (arr) arr.push(pt);
    else pathTranslations.set(pt.starter_path_id, [pt]);
  }

  const zipsByCity = new Map<string, string[]>();
  const municipalityCorpus = new Map<number, string>();
  for (const m of bundle.municipalities) {
    const zips = m.zip_prefixes ?? [];
    zipsByCity.set(m.name.toLowerCase(), zips);
    municipalityCorpus.set(
      m.id,
      `${m.name} ${m.county} ${m.state} ${zips.join(" ")}`.toLowerCase()
    );
  }

  const resourceCorpus = new Map<number, string>();
  const resourceZips = new Map<number, string[]>();
  for (const r of bundle.resources) {
    const allTrs = resourceTranslations.get(r.id) ?? [];
    const cityZips = zipsByCity.get(r.city.toLowerCase()) ?? [];
    resourceZips.set(r.id, cityZips);
    resourceCorpus.set(
      r.id,
      [
        r.org_name,
        r.category,
        r.city,
        r.county,
        r.address,
        r.hours_summary,
        cityZips.join(" "),
        r.no_id_required ? "no id بدون هوية sin id bez lične আইডি লাগে না" : "",
        r.walk_in ? "walk in walk-in حضور مباشر sin cita bez najave সরাসরি" : "",
        r.is_free ? "free مجاني gratis besplatno বিনামূল্যে" : "",
        ...allTrs.flatMap((t) => [
          t.title,
          t.plain_summary,
          t.what_to_bring,
          ...(t.how_to_start_steps ?? []),
        ]),
      ]
        .join(" ")
        .toLowerCase()
    );
  }

  const pathCorpus = new Map<number, string>();
  for (const sp of bundle.starter_paths) {
    const allTrs = pathTranslations.get(sp.id) ?? [];
    pathCorpus.set(
      sp.id,
      [
        sp.slug,
        sp.category,
        ...allTrs.flatMap((t) => [t.title, t.subtitle, ...(t.steps_json ?? [])]),
      ]
        .join(" ")
        .toLowerCase()
    );
  }

  return {
    bundle,
    resourceCorpus,
    resourceZips,
    resourceTranslations,
    pathCorpus,
    pathTranslations,
    municipalityCorpus,
  };
}

function isZipPrefixQuery(q: string): boolean {
  return q.length >= 3 && /^\d+$/.test(q);
}

/**
 * Single source of truth for matching a resource against a query (used by BOTH
 * the Universal Search dropdown and the Directory grid underneath).
 */
export function resourceMatchesQuery(
  index: HubSearchIndex,
  resource: ResourceRow,
  rawQuery: string
): { matched: boolean; zipMatch: boolean } {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return { matched: true, zipMatch: false };

  const zips = index.resourceZips.get(resource.id) ?? [];
  const zipMatch =
    isZipPrefixQuery(q) && zips.some((z) => q.startsWith(z) || z.startsWith(q));
  if (zipMatch) return { matched: true, zipMatch: true };

  const corpus = index.resourceCorpus.get(resource.id) ?? "";
  const tokens = q.split(/\s+/).filter(Boolean);
  return {
    matched: tokens.every((t) => corpus.includes(t)),
    zipMatch: false,
  };
}

export function searchHubIndex(
  index: HubSearchIndex,
  rawQuery: string,
  targetLang: LangCode,
  maxResults = 18
): UniversalSearchHit[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const tokens = q.split(/\s+/).filter(Boolean);
  const hits: UniversalSearchHit[] = [];
  const zipQ = isZipPrefixQuery(q);

  for (const sp of index.bundle.starter_paths) {
    const corpus = index.pathCorpus.get(sp.id) ?? "";
    if (tokens.every((t) => corpus.includes(t))) {
      const allTrs = index.pathTranslations.get(sp.id) ?? [];
      const pref =
        allTrs.find((t) => t.lang === targetLang) ?? allTrs.find((t) => t.lang === "en");
      const title = pref?.title ?? sp.slug;
      hits.push({
        entity_type: "starter_path",
        entity_id: sp.id,
        slug: sp.slug,
        category: sp.category,
        title,
        subtitle: pref?.subtitle ?? "",
        city: "Metro Detroit",
        county: "Regional",
        match_hint: "Starter Path",
        rank: title.toLowerCase().includes(q) ? 100 : 88,
      });
    }
  }

  const isNoIdQuery =
    q.includes("no id") ||
    q.includes("بدون هوية") ||
    q.includes("sin id") ||
    q.includes("bez lične");
  const isWalkInQuery =
    q.includes("walk") || q.includes("حضور مباشر") || q.includes("sin cita");

  for (const r of index.bundle.resources) {
    const { matched, zipMatch } = resourceMatchesQuery(index, r, q);
    if (!matched) continue;

    const allTrs = index.resourceTranslations.get(r.id) ?? [];
    const pref =
      allTrs.find((t) => t.lang === targetLang) ?? allTrs.find((t) => t.lang === "en");
    const title = pref?.title ?? r.org_name;

    let rank = 80;
    if (title.toLowerCase().includes(q)) rank = 98;
    else if (r.org_name.toLowerCase().includes(q)) rank = 95;
    else if (zipMatch || r.city.toLowerCase().includes(q) || r.county.toLowerCase().includes(q))
      rank = 91;
    else if (r.category.toLowerCase().includes(q)) rank = 86;

    let matchHint = `${r.city} · ${r.county} County`;
    if (zipMatch) matchHint = `Matched ZIP · ${r.city}`;
    else if (isNoIdQuery && r.no_id_required) matchHint = "No ID Needed";
    else if (isWalkInQuery && r.walk_in) matchHint = "Walk-In Welcome";

    hits.push({
      entity_type: "resource",
      entity_id: r.id,
      slug: r.slug,
      category: r.category,
      title,
      subtitle: pref?.plain_summary ?? r.hours_summary,
      city: r.city,
      county: r.county,
      match_hint: matchHint,
      rank,
    });
  }

  for (const m of index.bundle.municipalities) {
    const zips = m.zip_prefixes ?? [];
    const zipMatch = zipQ && zips.some((z) => q.startsWith(z) || z.startsWith(q));
    const corpus = index.municipalityCorpus.get(m.id) ?? "";
    if (zipMatch || tokens.every((t) => corpus.includes(t))) {
      hits.push({
        entity_type: "municipality",
        entity_id: m.id,
        slug: m.slug,
        category: "location",
        title: `${m.name}, ${m.state}`,
        subtitle: `${m.county} County · ZIPs: ${zips.join(", ")}`,
        city: m.name,
        county: m.county,
        match_hint: `${m.county} County`,
        rank: zipMatch ? 94 : 89,
      });
    }
  }

  hits.sort((a, b) => b.rank - a.rank || a.title.localeCompare(b.title));
  return hits.slice(0, maxResults);
}
