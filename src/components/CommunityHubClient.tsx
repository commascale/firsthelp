"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  APP_CONFIG,
  LANGUAGES,
  hasCrisisKeyword,
  type CategoryCode,
  type LangCode,
} from "@/lib/config";
import { UI_STRINGS } from "@/lib/i18n";
import {
  getBackend,
  type HubBundle,
  type ResourceRow,
  type ResourceTranslationRow,
  type StarterPathTranslationRow,
  type UniversalSearchHit,
} from "@/lib/backend";
import {
  buildHubSearchIndex,
  readCachedBundle,
  resourceMatchesQuery,
  writeCachedBundle,
} from "@/lib/hubData";
import { formatDetroitDate } from "@/lib/formatters";
import { mapsDirectionUrl, safeExternalUrl, safeTelHref } from "@/lib/urlSafety";
import { AppShell } from "./AppShell";
import { CrisisBanner } from "./CrisisBanner";
import { UniversalSearchBar } from "./UniversalSearchBar";

const MetroDetroitMap = dynamic(() => import("./MetroDetroitMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[58dvh] min-h-[360px] items-center justify-center rounded-xl border border-slate-200 bg-white text-sm text-slate-600">
      Loading Metro Detroit map...
    </div>
  ),
});

const CATEGORY_ORDER: CategoryCode[] = [
  "newcomer",
  "food",
  "addiction",
  "housing",
  "health",
  "legal",
];

const INITIAL_VISIBLE_CARDS = 16;

const VALID_LANGS = new Set<string>(LANGUAGES.map((l) => l.code));
const VALID_CATS = new Set<string>(CATEGORY_ORDER);
const VALID_COUNTIES = new Set<string>(APP_CONFIG.counties);

interface CommunityHubClientProps {
  initialBundle?: HubBundle | null;
}

export function CommunityHubClient({ initialBundle = null }: CommunityHubClientProps) {
  const searchParams = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const timersRef = useRef<number[]>([]);

  const [lang, setLang] = useState<LangCode>(() => {
    const v = searchParams.get("lang");
    return v && VALID_LANGS.has(v) ? (v as LangCode) : "en";
  });
  const [viewMode, setViewMode] = useState<"list" | "map">(() =>
    searchParams.get("view") === "map" ? "map" : "list"
  );
  const [selectedCategory, setSelectedCategory] = useState<CategoryCode | "all">(() => {
    const v = searchParams.get("cat");
    return v && VALID_CATS.has(v) ? (v as CategoryCode) : "all";
  });
  const [selectedCounty, setSelectedCounty] = useState<string>(() => {
    const v = searchParams.get("county");
    return v && VALID_COUNTIES.has(v) ? v : "all";
  });
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get("q") ?? "");
  const deferredQuery = useDeferredValue(searchQuery);
  const [onlyNoId, setOnlyNoId] = useState(() => searchParams.get("noId") === "1");
  const [onlyWalkIn, setOnlyWalkIn] = useState(() => searchParams.get("walkIn") === "1");
  const [onlyFree, setOnlyFree] = useState(() => searchParams.get("free") === "1");
  const [onlyEvents, setOnlyEvents] = useState(() => searchParams.get("events") === "1");
  const [showAllCards, setShowAllCards] = useState(false);

  const [bundle, setBundle] = useState<HubBundle | null>(initialBundle);
  const [loading, setLoading] = useState(!initialBundle);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activePathSlug, setActivePathSlug] = useState<string | null>(null);
  const [highlightedResourceId, setHighlightedResourceId] = useState<number | null>(null);
  const [expandedCards, setExpandedCards] = useState<Record<number, boolean>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [flaggedIds, setFlaggedIds] = useState<Record<number, boolean>>({});
  const [liveStatus, setLiveStatus] = useState("");

  const currentLangMeta = useMemo(
    () => LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0],
    [lang]
  );
  const strings = UI_STRINGS[lang];

  // Persist active filters, search, view, and language to URL without polluting browser history
  useEffect(() => {
    const params = new URLSearchParams();
    if (lang !== "en") params.set("lang", lang);
    if (selectedCategory !== "all") params.set("cat", selectedCategory);
    if (selectedCounty !== "all") params.set("county", selectedCounty);
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (viewMode === "map") params.set("view", "map");
    if (onlyNoId) params.set("noId", "1");
    if (onlyWalkIn) params.set("walkIn", "1");
    if (onlyFree) params.set("free", "1");
    if (onlyEvents) params.set("events", "1");
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [
    lang,
    selectedCategory,
    selectedCounty,
    searchQuery,
    viewMode,
    onlyNoId,
    onlyWalkIn,
    onlyFree,
    onlyEvents,
  ]);

  // Sync <html lang dir> for RTL Arabic and restore LTR cleanly when leaving this route
  useEffect(() => {
    document.documentElement.lang = currentLangMeta.code;
    document.documentElement.dir = currentLangMeta.dir;
    return () => {
      document.documentElement.lang = "en";
      document.documentElement.dir = "ltr";
    };
  }, [currentLangMeta]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);

  useEffect(() => {
    if (initialBundle) return;
    let cancelled = false;

    async function loadClientBundle() {
      const cached = readCachedBundle();
      if (cached) {
        setBundle(cached);
        setLoading(false);
        return;
      }

      try {
        const backend = getBackend();
        const { data, error } = await backend.rpc("get_hub_bundle");
        if (cancelled) return;
        if (error) {
          setLoadError(error.message || "Unable to load verified resources.");
          return;
        }
        if (data) {
          const fresh = data as HubBundle;
          setBundle(fresh);
          writeCachedBundle(fresh);
          setLoadError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Could not load the directory right now. Please refresh."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadClientBundle();
    return () => {
      cancelled = true;
    };
  }, [initialBundle]);

  const searchIndex = useMemo(
    () => (bundle ? buildHubSearchIndex(bundle) : null),
    [bundle]
  );

  const resources = useMemo(() => bundle?.resources ?? [], [bundle]);
  const starterPaths = useMemo(() => bundle?.starter_paths ?? [], [bundle]);

  const translations = useMemo(() => {
    const map: Record<number, ResourceTranslationRow> = {};
    if (!bundle) return map;
    for (const row of bundle.translations) {
      if (row.lang === lang || (!map[row.resource_id] && row.lang === "en")) {
        map[row.resource_id] = row;
      }
    }
    return map;
  }, [bundle, lang]);

  const pathTranslations = useMemo(() => {
    const map: Record<number, StarterPathTranslationRow> = {};
    if (!bundle) return map;
    for (const row of bundle.starter_path_translations) {
      if (row.lang === lang || (!map[row.starter_path_id] && row.lang === "en")) {
        map[row.starter_path_id] = row;
      }
    }
    return map;
  }, [bundle, lang]);

  const activeStarterPath = useMemo(() => {
    if (!activePathSlug) return null;
    const found = starterPaths.find((p) => p.slug === activePathSlug);
    if (!found) return null;
    return { path: found, tr: pathTranslations[found.id] };
  }, [activePathSlug, starterPaths, pathTranslations]);

  const isCrisisElevated = useMemo(() => {
    return (
      selectedCategory === "addiction" ||
      selectedCategory === "housing" ||
      hasCrisisKeyword(searchQuery)
    );
  }, [selectedCategory, searchQuery]);

  const hasActiveFilters =
    selectedCategory !== "all" ||
    selectedCounty !== "all" ||
    onlyNoId ||
    onlyWalkIn ||
    onlyFree ||
    onlyEvents ||
    searchQuery.trim().length > 0;

  const filteredResources = useMemo(() => {
    const q = deferredQuery.trim();
    return resources.filter((item) => {
      if (selectedCategory !== "all" && item.category !== selectedCategory) return false;
      if (selectedCounty !== "all" && item.county !== selectedCounty) return false;
      if (onlyNoId && !item.no_id_required) return false;
      if (onlyWalkIn && !item.walk_in) return false;
      if (onlyFree && !item.is_free) return false;
      if (onlyEvents && !item.is_event) return false;

      if (q && searchIndex) {
        if (highlightedResourceId === item.id) return true;
        return resourceMatchesQuery(searchIndex, item, q).matched;
      }
      return true;
    });
  }, [
    resources,
    selectedCategory,
    selectedCounty,
    onlyNoId,
    onlyWalkIn,
    onlyFree,
    onlyEvents,
    deferredQuery,
    searchIndex,
    highlightedResourceId,
  ]);

  const visibleResources = useMemo(() => {
    if (showAllCards || hasActiveFilters || highlightedResourceId !== null) {
      return filteredResources;
    }
    return filteredResources.slice(0, INITIAL_VISIBLE_CARDS);
  }, [filteredResources, showAllCards, hasActiveFilters, highlightedResourceId]);

  function resetAllFilters() {
    setSelectedCategory("all");
    setSelectedCounty("all");
    setOnlyNoId(false);
    setOnlyWalkIn(false);
    setOnlyFree(false);
    setOnlyEvents(false);
    setSearchQuery("");
    setActivePathSlug(null);
    setHighlightedResourceId(null);
  }

  const jumpToResourceCard = useCallback((resourceId: number) => {
    setViewMode("list");
    setSelectedCategory("all");
    setSelectedCounty("all");
    setOnlyNoId(false);
    setOnlyWalkIn(false);
    setOnlyFree(false);
    setOnlyEvents(false);
    setSearchQuery("");
    setShowAllCards(true);
    setHighlightedResourceId(resourceId);
    setExpandedCards((prev) => ({ ...prev, [resourceId]: true }));
    const id = window.setTimeout(() => {
      const card = document.getElementById(`resource-card-${resourceId}`);
      if (card) {
        card.scrollIntoView({ behavior: "auto", block: "center" });
        card.focus();
      }
    }, 80);
    timersRef.current.push(id);
  }, []);

  const handleSelectUniversalHit = useCallback(
    (hit: UniversalSearchHit) => {
      if (hit.entity_type === "starter_path") {
        const cat = hit.category as CategoryCode;
        setViewMode("list");
        setActivePathSlug(hit.slug);
        setSelectedCategory(cat);
        setSelectedCounty("all");
        setSearchQuery("");
        setHighlightedResourceId(null);
        document
          .getElementById("starter-paths-heading")
          ?.scrollIntoView({ behavior: "auto", block: "start" });
        return;
      }

      if (hit.entity_type === "municipality") {
        setSelectedCounty(hit.county);
        setSelectedCategory("all");
        setSearchQuery("");
        setHighlightedResourceId(null);
        document
          .getElementById("directory-heading")
          ?.scrollIntoView({ behavior: "auto", block: "start" });
        return;
      }

      if (hit.entity_type === "resource") {
        jumpToResourceCard(hit.entity_id);
      }
    },
    [jumpToResourceCard]
  );

  function handleMobileSearchTap() {
    window.scrollTo({ top: 0, behavior: "auto" });
    const id = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 120);
    timersRef.current.push(id);
  }

  async function handleCopyShare(item: ResourceRow, tr?: ResourceTranslationRow) {
    const safeSrc = safeExternalUrl(item.source_url);
    const text = [
      tr?.title ?? item.org_name,
      tr?.plain_summary ?? "",
      item.phone ? `${strings.callAction}: ${item.phone}` : "",
      item.is_confidential_location ? strings.confidentialNote : item.address,
      `${strings.hoursLabel}: ${item.hours_summary}`,
      `${strings.officialSource}: ${safeSrc}`,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: tr?.title ?? item.org_name,
          text,
          url: safeSrc,
        });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setLiveStatus(`${tr?.title ?? item.org_name}: ${strings.copiedNotice}`);
      const id = window.setTimeout(() => setCopiedId(null), 2500);
      timersRef.current.push(id);
    } catch {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedId(item.id);
        const id = window.setTimeout(() => setCopiedId(null), 2500);
        timersRef.current.push(id);
      } catch {
        setLiveStatus("Share unavailable in this browser.");
      }
    }
  }

  async function handleFlagOutdated(resourceId: number) {
    if (flaggedIds[resourceId]) return;
    try {
      const backend = getBackend();
      const { error } = await backend.from("verification_logs").insert({
        resource_id: resourceId,
        action: "flagged_outdated",
        note: `Flagged anonymously via hub (${lang})`,
      });
      if (error) {
        setLiveStatus("Could not submit report right now.");
        return;
      }
      setFlaggedIds((prev) => ({ ...prev, [resourceId]: true }));
      setLiveStatus(strings.flaggedThanks);
    } catch {
      setLiveStatus("Could not submit report right now.");
    }
  }

  return (
    <AppShell
      lang={lang}
      onLangChange={setLang}
      onMobileSearchTap={handleMobileSearchTap}
      topBanner={<CrisisBanner elevated={isCrisisElevated} strings={strings} />}
    >
      <div aria-live="polite" className="sr-only">
        {liveStatus}
      </div>

      {/* Focused Search Header (No decorative gradient box or marketing pills) */}
      <section className="pb-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              {strings.heroTitle}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{strings.heroSubtitle}</p>
          </div>
          <Link
            href={`/guide?lang=${lang}`}
            className="no-print hidden min-h-9 shrink-0 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 transition hover:bg-slate-50 sm:inline-flex"
          >
            {strings.printChecklist}
          </Link>
        </div>

        <div className="no-print mt-4">
          <UniversalSearchBar
            lang={lang}
            strings={strings}
            query={searchQuery}
            searchIndex={searchIndex}
            onQueryChange={(q) => {
              setSearchQuery(q);
              setHighlightedResourceId(null);
            }}
            onSelectHit={handleSelectUniversalHit}
            inputRef={searchInputRef}
          />
        </div>
      </section>

      {/* Compact Situation Strip (Full-area clickable cards, reveals 3-step checklist on selection) */}
      <section className="border-t border-slate-200/80 pt-4" aria-labelledby="starter-paths-heading">
        <div className="flex items-baseline justify-between gap-3">
          <h2
            id="starter-paths-heading"
            className="text-sm font-semibold text-slate-900"
          >
            {strings.starterPathsTitle}
          </h2>
          {activeStarterPath && (
            <button
              type="button"
              onClick={() => {
                setActivePathSlug(null);
                setSelectedCategory("all");
              }}
              className="text-xs font-medium text-[#0b5d56] hover:underline"
            >
              {strings.clearFilters}
            </button>
          )}
        </div>

        <div className="no-scrollbar -mx-4 mt-2.5 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
          {starterPaths.map((path) => {
            const ptr = pathTranslations[path.id];
            const isSelected = activePathSlug === path.slug;
            return (
              <button
                key={path.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  const nextSlug = isSelected ? null : path.slug;
                  setActivePathSlug(nextSlug);
                  setSelectedCategory(nextSlug ? path.category : "all");
                }}
                className={
                  isSelected
                    ? "flex w-[76vw] max-w-xs shrink-0 snap-start flex-col justify-between rounded-xl border border-[#0b5d56] bg-teal-50/70 p-3.5 text-start transition lg:w-auto lg:max-w-none"
                    : "flex w-[76vw] max-w-xs shrink-0 snap-start flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 text-start transition hover:border-slate-300 hover:bg-slate-50/60 lg:w-auto lg:max-w-none"
                }
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-950">
                    {ptr?.title ?? path.slug}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 text-xs ${
                      isSelected ? "text-[#0b5d56]" : "text-slate-400"
                    }`}
                  >
                    {isSelected ? "▾" : "→"}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 line-clamp-2">
                  {ptr?.subtitle ?? ""}
                </p>
              </button>
            );
          })}
        </div>

        {/* Expanded 3-step checklist only for the active situation */}
        {activeStarterPath?.tr?.steps_json && activeStarterPath.tr.steps_json.length > 0 && (
          <div className="mt-3 rounded-xl border border-teal-200 bg-white p-4">
            <p className="text-sm font-semibold text-slate-950">
              {activeStarterPath.tr.title}
            </p>
            <ol className="mt-2 grid gap-2 text-xs leading-relaxed text-slate-700 sm:grid-cols-3">
              {activeStarterPath.tr.steps_json.map((step, i) => (
                <li key={i} className="flex gap-2">
                  <span className="font-semibold text-[#0b5d56]">{i + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      {/* Verified Directory + Inline Border-Minimal Filters */}
      <section className="mt-6 border-t border-slate-200/80 pt-5" aria-labelledby="directory-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <h2
              id="directory-heading"
              className="text-lg font-semibold tracking-tight text-slate-950"
            >
              {strings.directoryTitle}
            </h2>
            <span className="text-sm tabular-nums text-slate-500">
              {filteredResources.length}
            </span>
          </div>

          <div className="no-print flex items-center gap-2">
            <Link
              href={`/guide?lang=${lang}`}
              className="inline-flex min-h-9 items-center px-2 text-xs font-medium text-slate-600 hover:text-[#0b5d56] hover:underline sm:hidden"
            >
              {strings.printChecklist}
            </Link>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex min-h-9 items-center px-2 text-xs font-medium text-[#0b5d56] hover:underline"
              >
                {strings.clearFilters}
              </button>
            )}

            <div
              role="group"
              aria-label="Directory view mode"
              className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={
                  viewMode === "list"
                    ? "min-h-9 rounded-md bg-slate-900 px-3 text-xs font-medium text-white sm:min-h-8"
                    : "min-h-9 rounded-md px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:min-h-8"
                }
              >
                {strings.listView}
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "map"}
                onClick={() => setViewMode("map")}
                className={
                  viewMode === "map"
                    ? "min-h-9 rounded-md bg-slate-900 px-3 text-xs font-medium text-white sm:min-h-8"
                    : "min-h-9 rounded-md px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:min-h-8"
                }
              >
                {strings.mapView}
              </button>
            </div>
          </div>
        </div>

        {/* Clean Unboxed Filter Controls (Consistent heights, radii, and typography) */}
        <div className="no-print mt-3 space-y-2.5">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              aria-pressed={selectedCategory === "all"}
              onClick={() => {
                setSelectedCategory("all");
                setActivePathSlug(null);
              }}
              className={
                selectedCategory === "all"
                  ? "inline-flex min-h-10 shrink-0 items-center rounded-lg bg-slate-900 px-3 text-xs font-medium text-white sm:min-h-8"
                  : "inline-flex min-h-10 shrink-0 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-8"
              }
            >
              {strings.allCategories}
            </button>
            {CATEGORY_ORDER.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedCategory(cat);
                    setActivePathSlug(null);
                  }}
                  className={
                    active
                      ? "inline-flex min-h-10 shrink-0 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white sm:min-h-8"
                      : "inline-flex min-h-10 shrink-0 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-8"
                  }
                >
                  {strings.categories[cat]}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="county-filter" className="sr-only">
              {strings.allCounties}
            </label>
            <select
              id="county-filter"
              value={selectedCounty}
              onChange={(e) => setSelectedCounty(e.target.value)}
              className="min-h-10 rounded-lg border border-slate-300 bg-white py-1 ps-3 pe-7 text-xs font-medium text-slate-800 sm:min-h-8"
            >
              <option value="all">{strings.allCounties}</option>
              {APP_CONFIG.counties.map((county) => (
                <option key={county} value={county}>
                  {county}
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-pressed={onlyNoId}
              onClick={() => setOnlyNoId((prev) => !prev)}
              className={
                onlyNoId
                  ? "inline-flex min-h-10 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white sm:min-h-8"
                  : "inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-8"
              }
            >
              {strings.filterNoId}
            </button>

            <button
              type="button"
              aria-pressed={onlyWalkIn}
              onClick={() => setOnlyWalkIn((prev) => !prev)}
              className={
                onlyWalkIn
                  ? "inline-flex min-h-10 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white sm:min-h-8"
                  : "inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-8"
              }
            >
              {strings.filterWalkIn}
            </button>

            <button
              type="button"
              aria-pressed={onlyFree}
              onClick={() => setOnlyFree((prev) => !prev)}
              className={
                onlyFree
                  ? "inline-flex min-h-10 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white sm:min-h-8"
                  : "inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-8"
              }
            >
              {strings.filterFree}
            </button>

            <button
              type="button"
              aria-pressed={onlyEvents}
              onClick={() => setOnlyEvents((prev) => !prev)}
              className={
                onlyEvents
                  ? "inline-flex min-h-10 items-center rounded-lg bg-amber-700 px-3 text-xs font-medium text-white sm:min-h-8"
                  : "inline-flex min-h-10 items-center rounded-lg border border-amber-300 bg-amber-50/70 px-3 text-xs font-medium text-amber-900 hover:bg-amber-100/70 sm:min-h-8"
              }
            >
              {strings.filterEvents}
            </button>
          </div>
        </div>

        {/* Loading / Error / Map / Directory List */}
        {loading ? (
          <div className="mt-4 grid gap-3.5 md:grid-cols-2">
            {[1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className="h-52 motion-safe:animate-pulse rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="h-3.5 w-1/3 rounded bg-slate-200" />
                <div className="mt-3 h-5 w-3/4 rounded bg-slate-200" />
                <div className="mt-3 h-10 w-full rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
          >
            <p className="font-semibold">Unable to load directory</p>
            <p className="mt-1">{loadError}</p>
          </div>
        ) : filteredResources.length === 0 ? (
          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm text-slate-700">{strings.emptyState}</p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-3 inline-flex min-h-10 items-center rounded-lg bg-[#0b5d56] px-4 text-xs font-medium text-white"
            >
              {strings.clearFilters}
            </button>
          </div>
        ) : viewMode === "map" ? (
          <div className="mt-4">
            <MetroDetroitMap
              resources={filteredResources}
              translations={translations}
              dir={currentLangMeta.dir}
              callLabel={strings.callAction}
              directionsLabel={strings.directionsAction}
              detailsLabel={strings.detailsLabel}
              onSelectResource={jumpToResourceCard}
            />
          </div>
        ) : (
          <>
            <div className="mt-4 grid gap-3.5 md:grid-cols-2">
              {visibleResources.map((item) => {
                const tr = translations[item.id];
                const isFlagged = Boolean(flaggedIds[item.id]);
                const isHighlighted = highlightedResourceId === item.id;
                const isExpanded = Boolean(expandedCards[item.id]);
                const safeSrcUrl = safeExternalUrl(item.source_url);
                const telHref = safeTelHref(item.phone);
                const isConfidential = Boolean(item.is_confidential_location);

                return (
                  <article
                    key={item.id}
                    id={`resource-card-${item.id}`}
                    tabIndex={-1}
                    className={`flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition sm:p-5 ${
                      isHighlighted ? "ring-2 ring-[#0b5d56] ring-offset-2" : ""
                    }`}
                  >
                    <div>
                      {/* Calm metadata header: plain location text + exception badge only for Pop-Up Events */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-500">
                          {item.city}, {item.county} County
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.is_event && (
                            <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                              {strings.popUpBadge}
                            </span>
                          )}
                          {item.no_id_required && (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                              {strings.noIdBadge}
                            </span>
                          )}
                          {item.walk_in && (
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                              {strings.walkInBadge}
                            </span>
                          )}
                        </div>
                      </div>

                      <h3 className="mt-2 text-base font-semibold leading-snug text-slate-950">
                        {tr?.title ?? item.org_name}
                      </h3>
                      {tr?.title && tr.title !== item.org_name && (
                        <p className="mt-0.5 text-xs text-slate-500">{item.org_name}</p>
                      )}

                      <p className="mt-2 text-sm leading-relaxed text-slate-700">
                        {tr?.plain_summary ?? item.hours_summary}
                      </p>

                      {/* Clean unboxed hours & address (no nested card!) */}
                      <dl className="mt-3 space-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-700">
                        <div>
                          <dt className="inline font-medium text-slate-900">
                            {strings.hoursLabel}:{" "}
                          </dt>
                          <dd className="inline">{item.hours_summary}</dd>
                        </div>
                        <div className="text-slate-600">
                          {isConfidential ? (
                            strings.confidentialNote
                          ) : (
                            <bdi dir="ltr">{item.address}</bdi>
                          )}
                        </div>
                      </dl>

                      {/* Print-only contact & steps */}
                      <div className="mt-2 hidden text-xs text-slate-900 print:block">
                        {item.phone && (
                          <p className="font-semibold">
                            {strings.callAction}: <bdi dir="ltr">{item.phone}</bdi>
                          </p>
                        )}
                        <p className="break-all">{safeSrcUrl}</p>
                        {tr?.what_to_bring && (
                          <p className="mt-1">
                            <strong>{strings.whatToBring}:</strong> {tr.what_to_bring}
                          </p>
                        )}
                      </div>

                      {(tr?.what_to_bring ||
                        (tr?.how_to_start_steps && tr.how_to_start_steps.length > 0)) && (
                        <div className="no-print mt-2">
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-controls={`steps-panel-${item.id}`}
                            onClick={() =>
                              setExpandedCards((prev) => ({
                                ...prev,
                                [item.id]: !prev[item.id],
                              }))
                            }
                            className="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-[#0b5d56] hover:underline"
                          >
                            <span>
                              {isExpanded ? strings.hideSteps : strings.showSteps}
                            </span>
                            <span aria-hidden="true">{isExpanded ? "▴" : "▾"}</span>
                          </button>

                          {isExpanded && (
                            <div
                              id={`steps-panel-${item.id}`}
                              className="mt-2 space-y-2 border-t border-slate-100 pt-2.5 text-xs text-slate-700"
                            >
                              {tr?.what_to_bring && (
                                <p>
                                  <strong className="font-medium text-slate-900">
                                    {strings.whatToBring}:{" "}
                                  </strong>
                                  {tr.what_to_bring}
                                </p>
                              )}
                              {tr?.how_to_start_steps &&
                                tr.how_to_start_steps.length > 0 && (
                                  <div>
                                    <p className="font-medium text-slate-900">
                                      {strings.howToStart}
                                    </p>
                                    <ol className="mt-1 list-decimal space-y-1 ps-4">
                                      {tr.how_to_start_steps.map((step, idx) => (
                                        <li key={idx}>{step}</li>
                                      ))}
                                    </ol>
                                  </div>
                                )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="no-print mt-4 border-t border-slate-100 pt-3">
                      <div
                        className={`grid gap-2 ${
                          isConfidential ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
                        }`}
                      >
                        {telHref ? (
                          <a
                            href={telHref}
                            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-[#0b5d56]/30 bg-teal-50/80 px-3 text-xs font-semibold text-[#0b5d56] transition hover:bg-teal-100"
                          >
                            <span>{strings.callAction}:</span>
                            <bdi dir="ltr">{item.phone}</bdi>
                          </a>
                        ) : (
                          <a
                            href={safeSrcUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#0b5d56]/30 bg-teal-50/80 px-3 text-xs font-semibold text-[#0b5d56] transition hover:bg-teal-100"
                          >
                            {strings.officialSource}
                          </a>
                        )}

                        {!isConfidential && (
                          <a
                            href={mapsDirectionUrl(item.address, item.org_name)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 transition hover:bg-slate-50"
                          >
                            {strings.directionsAction}
                          </a>
                        )}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <div className="flex items-center gap-3">
                          <a
                            href={safeSrcUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-8 items-center text-slate-600 hover:text-[#0b5d56] hover:underline"
                          >
                            {strings.officialSource}
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyShare(item, tr)}
                            className="inline-flex min-h-8 items-center text-slate-600 hover:text-[#0b5d56] hover:underline"
                          >
                            {copiedId === item.id
                              ? strings.copiedNotice
                              : strings.shareAction}
                          </button>
                        </div>

                        <div className="flex items-center gap-3">
                          <span>
                            {strings.verifiedLabel}{" "}
                            {formatDetroitDate(item.last_verified_at, lang)}
                          </span>
                          <button
                            type="button"
                            disabled={isFlagged}
                            onClick={() => handleFlagOutdated(item.id)}
                            className="min-h-8 text-slate-500 hover:text-red-700 hover:underline disabled:text-emerald-700 disabled:no-underline"
                          >
                            {isFlagged ? strings.flaggedThanks : strings.flagOutdated}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {visibleResources.length < filteredResources.length && (
              <div className="no-print mt-5 text-center">
                <button
                  type="button"
                  onClick={() => setShowAllCards(true)}
                  className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-900 transition hover:bg-slate-50"
                >
                  {strings.showMorePrefix} ({filteredResources.length})
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </AppShell>
  );
}
