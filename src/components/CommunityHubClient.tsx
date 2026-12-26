"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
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
import { mapsDirectionUrl, safeExternalUrl, safeTelHref } from "@/lib/urlSafety";
import { AppShell } from "./AppShell";
import { CrisisBanner } from "./CrisisBanner";
import { UniversalSearchBar } from "./UniversalSearchBar";

const MetroDetroitMap = dynamic(() => import("./MetroDetroitMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[58dvh] min-h-[360px] items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-600">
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

const CATEGORY_ACCENT: Record<CategoryCode, string> = {
  newcomer: "border-s-teal-600",
  food: "border-s-emerald-600",
  addiction: "border-s-rose-600",
  housing: "border-s-amber-600",
  health: "border-s-sky-600",
  legal: "border-s-indigo-600",
};

const INITIAL_VISIBLE_CARDS = 16;

function formatVerifiedDate(iso: string, lang: LangCode): string {
  try {
    return new Intl.DateTimeFormat(lang, {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "America/Detroit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

interface CommunityHubClientProps {
  initialBundle?: HubBundle | null;
}

export function CommunityHubClient({ initialBundle = null }: CommunityHubClientProps) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const timersRef = useRef<number[]>([]);

  const [lang, setLang] = useState<LangCode>("en");
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [selectedCategory, setSelectedCategory] = useState<CategoryCode | "all">("all");
  const [selectedCounty, setSelectedCounty] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const deferredQuery = useDeferredValue(searchQuery);
  const [onlyNoId, setOnlyNoId] = useState(false);
  const [onlyWalkIn, setOnlyWalkIn] = useState(false);
  const [onlyFree, setOnlyFree] = useState(false);
  const [onlyEvents, setOnlyEvents] = useState(false);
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

  // Sync <html lang dir> for RTL Arabic and restore LTR cleanly when leaving this route
  useEffect(() => {
    document.documentElement.lang = currentLangMeta.code;
    document.documentElement.dir = currentLangMeta.dir;
    return () => {
      document.documentElement.lang = "en";
      document.documentElement.dir = "ltr";
    };
  }, [currentLangMeta]);

  // Clear pending timers cleanly on unmount
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);

  // Load bundle ONLY when not already pre-rendered by SSR (eliminates double-fetch & stale overwrites!)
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
              : "Could not reach the Amplify Serverless PostgreSQL backend."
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

  // Precompute multilingual search index ONCE per bundle (0ms keystroke search!)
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

  // Uses the exact same unified search index as UniversalSearchBar (zero dropdown/grid mismatch!)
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

      {/* Hero + Universal Search Spotlight */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0b5d56] via-[#0d4d4b] to-slate-950 p-5 text-white shadow-md sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-semibold text-emerald-100">
              {strings.anonymousBadge}
            </span>
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
              {resources.length > 0 ? `${resources.length} ${strings.verifiedLabel} · ` : ""}
              {strings.freeBadge}
            </span>
          </div>
          <Link
            href={`/guide?lang=${lang}`}
            className="no-print inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
          >
            <span>{strings.printChecklist}</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="h-3.5 w-3.5 rtl:rotate-180"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M3 10a.75.75 0 0 1 .75-.75h10.638L10.23 5.29a.75.75 0 1 1 1.04-1.08l5.5 5.25a.75.75 0 0 1 0 1.08l-5.5 5.25a.75.75 0 1 1-1.04-1.08l4.158-3.96H3.75A.75.75 0 0 1 3 10Z"
                clipRule="evenodd"
              />
            </svg>
          </Link>
        </div>

        <h1 className="mt-3.5 max-w-3xl text-[clamp(1.45rem,1.05rem+2vw,2.25rem)] font-extrabold leading-tight tracking-tight">
          {strings.heroTitle}
        </h1>
        <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-teal-50/90 sm:text-base">
          {strings.heroSubtitle}
        </p>

        <div className="no-print mt-5">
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

      {/* Guided Starter Paths */}
      <section className="mt-7" aria-labelledby="starter-paths-heading">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2
              id="starter-paths-heading"
              className="text-lg font-extrabold text-slate-950 sm:text-xl"
            >
              {strings.starterPathsTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              {strings.starterPathsSubtitle}
            </p>
          </div>
          <Link
            href={`/guide?lang=${lang}`}
            className="no-print inline-flex min-h-11 shrink-0 items-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition hover:bg-slate-50"
          >
            {strings.printChecklist}
          </Link>
        </div>

        <div className="no-scrollbar -mx-4 mt-3.5 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
          {starterPaths.map((path) => {
            const ptr = pathTranslations[path.id];
            const isSelected = activePathSlug === path.slug;
            return (
              <article
                key={path.id}
                className={
                  isSelected
                    ? "flex w-[84vw] max-w-xs shrink-0 snap-start flex-col justify-between rounded-2xl border-2 border-[#0b5d56] bg-teal-50/70 p-4 shadow-xs lg:w-auto lg:max-w-none"
                    : "flex w-[84vw] max-w-xs shrink-0 snap-start flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-teal-400 lg:w-auto lg:max-w-none"
                }
              >
                <div>
                  <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {strings.categories[path.category]}
                  </span>
                  <h3 className="mt-2 text-base font-bold text-slate-950">
                    {ptr?.title ?? path.slug}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {ptr?.subtitle ?? ""}
                  </p>
                  {ptr?.steps_json && ptr.steps_json.length > 0 && (
                    <ol className="mt-3 list-decimal space-y-1.5 ps-4 text-xs leading-relaxed text-slate-800">
                      {ptr.steps_json.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextSlug = isSelected ? null : path.slug;
                    setActivePathSlug(nextSlug);
                    setSelectedCategory(nextSlug ? path.category : "all");
                    document
                      .getElementById("directory-heading")
                      ?.scrollIntoView({ behavior: "auto", block: "start" });
                  }}
                  className="no-print mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#0b5d56] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#084742]"
                >
                  {strings.categories[path.category]}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Directory Header + List | Map Toggle */}
      <section className="mt-8" aria-labelledby="directory-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <h2
              id="directory-heading"
              className="text-lg font-extrabold text-slate-950 sm:text-xl"
            >
              {strings.directoryTitle}
            </h2>
            <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-bold text-slate-800">
              {filteredResources.length}
            </span>
          </div>

          <div className="no-print flex items-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="min-h-10 rounded-lg px-2.5 text-xs font-semibold text-[#0b5d56] underline underline-offset-2"
              >
                {strings.clearFilters}
              </button>
            )}

            <div
              role="group"
              aria-label="Directory view mode"
              className="inline-flex rounded-xl border border-slate-300 bg-white p-0.5"
            >
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={
                  viewMode === "list"
                    ? "min-h-10 rounded-lg bg-slate-950 px-3.5 py-1.5 text-xs font-bold text-white"
                    : "min-h-10 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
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
                    ? "min-h-10 rounded-lg bg-[#0b5d56] px-3.5 py-1.5 text-xs font-bold text-white"
                    : "min-h-10 rounded-lg px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                }
              >
                {strings.mapView}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile-friendly Filter Rail */}
        <div className="no-print mt-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              aria-pressed={selectedCategory === "all"}
              onClick={() => {
                setSelectedCategory("all");
                setActivePathSlug(null);
              }}
              className={
                selectedCategory === "all"
                  ? "min-h-11 shrink-0 rounded-full bg-slate-950 px-4 py-2 text-xs font-bold text-white"
                  : "min-h-11 shrink-0 rounded-full border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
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
                      ? "min-h-11 shrink-0 rounded-full bg-[#0b5d56] px-4 py-2 text-xs font-bold text-white"
                      : "min-h-11 shrink-0 rounded-full border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  }
                >
                  {strings.categories[cat]}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <label htmlFor="county-filter" className="sr-only">
              {strings.allCounties}
            </label>
            <select
              id="county-filter"
              value={selectedCounty}
              onChange={(e) => setSelectedCounty(e.target.value)}
              className="min-h-11 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-base font-semibold text-slate-900 sm:text-xs"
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
                  ? "min-h-11 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white"
                  : "min-h-11 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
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
                  ? "min-h-11 rounded-xl bg-sky-700 px-3.5 py-2 text-xs font-bold text-white"
                  : "min-h-11 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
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
                  ? "min-h-11 rounded-xl bg-[#0b5d56] px-3.5 py-2 text-xs font-bold text-white"
                  : "min-h-11 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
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
                  ? "min-h-11 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white"
                  : "min-h-11 rounded-xl border border-amber-300 bg-amber-50/70 px-3.5 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100"
              }
            >
              {strings.filterEvents}
            </button>
          </div>
        </div>

        {/* Loading / Error / Map / List */}
        {loading ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className="h-52 motion-safe:animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
              >
                <div className="h-4 w-1/3 rounded bg-slate-200" />
                <div className="mt-3 h-5 w-3/4 rounded bg-slate-200" />
                <div className="mt-3 h-12 w-full rounded bg-slate-100" />
              </div>
            ))}
            <p className="md:col-span-2 text-center text-xs font-medium text-slate-600">
              {strings.loadingDb}
            </p>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="mt-5 rounded-2xl border border-red-300 bg-red-50 p-5 text-sm text-red-900"
          >
            <p className="font-bold">Connection Notice</p>
            <p className="mt-1">{loadError}</p>
          </div>
        ) : filteredResources.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm text-slate-700">{strings.emptyState}</p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-[#0b5d56] px-4 py-2 text-xs font-bold text-white"
            >
              {strings.clearFilters}
            </button>
          </div>
        ) : viewMode === "map" ? (
          <div className="mt-5">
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
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {visibleResources.map((item) => {
                const tr = translations[item.id];
                const isFlagged = Boolean(flaggedIds[item.id]);
                const isHighlighted = highlightedResourceId === item.id;
                const isExpanded = Boolean(expandedCards[item.id]);
                const accentClass = CATEGORY_ACCENT[item.category] ?? "border-s-teal-600";
                const safeSrcUrl = safeExternalUrl(item.source_url);
                const telHref = safeTelHref(item.phone);
                const isConfidential = Boolean(item.is_confidential_location);

                return (
                  <article
                    key={item.id}
                    id={`resource-card-${item.id}`}
                    tabIndex={-1}
                    className={`flex flex-col justify-between rounded-2xl border border-slate-200 border-s-4 ${accentClass} bg-white p-4 shadow-xs transition sm:p-5 ${
                      isHighlighted ? "ring-2 ring-[#0b5d56] ring-offset-2" : ""
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.is_event && (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-950 ring-1 ring-amber-300">
                            {strings.popUpBadge}
                          </span>
                        )}
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                          {item.city} · {item.county}
                        </span>
                        {item.no_id_required && (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-950">
                            {strings.noIdBadge}
                          </span>
                        )}
                        {item.walk_in && (
                          <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-950">
                            {strings.walkInBadge}
                          </span>
                        )}
                        {item.is_free && (
                          <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-950">
                            {strings.freeResourceBadge}
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2.5 text-base font-extrabold leading-snug text-slate-950 sm:text-lg">
                        {tr?.title ?? item.org_name}
                      </h3>
                      <p className="mt-0.5 text-xs font-medium text-slate-600">
                        {item.org_name}
                      </p>

                      <p className="mt-2 text-sm leading-relaxed text-slate-700">
                        {tr?.plain_summary ?? item.hours_summary}
                      </p>

                      <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-800">
                        <p>
                          <strong className="font-semibold text-slate-950">
                            {strings.hoursLabel}:
                          </strong>{" "}
                          {item.hours_summary}
                        </p>
                        <p className="mt-1 text-slate-700">
                          {isConfidential ? (
                            strings.confidentialNote
                          ) : (
                            <bdi dir="ltr">{item.address}</bdi>
                          )}
                        </p>
                      </div>

                      {/* Print-only contact + steps block so printing `/` never loses phone numbers */}
                      <div className="mt-2 hidden text-xs text-slate-900 print:block">
                        {item.phone && (
                          <p className="font-bold">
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
                        <div className="no-print mt-2.5">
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
                            className="inline-flex min-h-10 items-center gap-1.5 text-xs font-bold text-[#0b5d56] hover:underline"
                          >
                            <span>
                              {isExpanded ? strings.hideSteps : strings.showSteps}
                            </span>
                            <span aria-hidden="true">{isExpanded ? "▴" : "▾"}</span>
                          </button>

                          {isExpanded && (
                            <div
                              id={`steps-panel-${item.id}`}
                              className="mt-2 space-y-2 rounded-xl border border-slate-200/80 bg-[#f8f7f3] p-3 text-xs text-slate-800"
                            >
                              {tr?.what_to_bring && (
                                <div>
                                  <p className="font-bold text-slate-950">
                                    {strings.whatToBring}
                                  </p>
                                  <p className="mt-0.5">{tr.what_to_bring}</p>
                                </div>
                              )}
                              {tr?.how_to_start_steps &&
                                tr.how_to_start_steps.length > 0 && (
                                  <div>
                                    <p className="font-bold text-slate-950">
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

                    <div className="no-print mt-4 border-t border-slate-100 pt-3.5">
                      <div
                        className={`grid gap-2 ${
                          isConfidential ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
                        }`}
                      >
                        {telHref ? (
                          <a
                            href={telHref}
                            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#0b5d56] px-3 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-[#084742]"
                          >
                            <span>{strings.callAction}:</span>
                            <bdi dir="ltr">{item.phone}</bdi>
                          </a>
                        ) : (
                          <a
                            href={safeSrcUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0b5d56] px-3 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-[#084742]"
                          >
                            {strings.officialSource}
                          </a>
                        )}

                        {!isConfidential && (
                          <a
                            href={mapsDirectionUrl(item.address, item.org_name)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 transition hover:bg-slate-50"
                          >
                            {strings.directionsAction}
                          </a>
                        )}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <div className="flex items-center gap-3">
                          <a
                            href={safeSrcUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-9 items-center font-semibold text-slate-700 underline underline-offset-2 hover:text-[#0b5d56]"
                          >
                            {strings.officialSource}
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyShare(item, tr)}
                            className="inline-flex min-h-9 items-center font-semibold text-slate-700 underline underline-offset-2 hover:text-[#0b5d56]"
                          >
                            {copiedId === item.id
                              ? strings.copiedNotice
                              : strings.shareAction}
                          </button>
                        </div>

                        <div className="flex items-center gap-3">
                          <span>
                            {strings.verifiedLabel}:{" "}
                            <strong className="font-semibold text-slate-800">
                              {formatVerifiedDate(item.last_verified_at, lang)}
                            </strong>
                          </span>
                          <button
                            type="button"
                            disabled={isFlagged}
                            onClick={() => handleFlagOutdated(item.id)}
                            className="min-h-9 font-medium text-slate-600 underline underline-offset-2 hover:text-red-700 disabled:text-emerald-700 disabled:no-underline"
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
              <div className="no-print mt-6 text-center">
                <button
                  type="button"
                  onClick={() => setShowAllCards(true)}
                  className="inline-flex min-h-12 items-center rounded-2xl border-2 border-[#0b5d56] bg-white px-6 py-2.5 text-sm font-bold text-[#0b5d56] shadow-xs transition hover:bg-teal-50"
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
