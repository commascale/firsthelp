"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  type ResourceRow,
  type ResourceTranslationRow,
  type StarterPathRow,
  type StarterPathTranslationRow,
  type UniversalSearchHit,
} from "@/lib/backend";
import { AppShell } from "./AppShell";
import { CrisisBanner } from "./CrisisBanner";
import { UniversalSearchBar } from "./UniversalSearchBar";

const CATEGORY_ORDER: CategoryCode[] = [
  "newcomer",
  "food",
  "addiction",
  "housing",
  "legal",
];

const CATEGORY_ACCENT: Record<CategoryCode, string> = {
  newcomer: "border-s-teal-600",
  food: "border-s-emerald-600",
  addiction: "border-s-rose-600",
  housing: "border-s-amber-600",
  legal: "border-s-indigo-600",
  health: "border-s-sky-600",
};

function formatVerifiedDate(iso: string, lang: LangCode): string {
  try {
    return new Intl.DateTimeFormat(lang, {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function mapsUrl(address: string, orgName: string): string {
  const q = encodeURIComponent(`${orgName}, ${address}`);
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

export function CommunityHubClient() {
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [lang, setLang] = useState<LangCode>("en");
  const [selectedCategory, setSelectedCategory] = useState<CategoryCode | "all">("all");
  const [selectedCounty, setSelectedCounty] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyNoId, setOnlyNoId] = useState(false);
  const [onlyWalkIn, setOnlyWalkIn] = useState(false);
  const [onlyFree, setOnlyFree] = useState(false);

  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [translations, setTranslations] = useState<Record<number, ResourceTranslationRow>>({});
  const [starterPaths, setStarterPaths] = useState<StarterPathRow[]>([]);
  const [pathTranslations, setPathTranslations] = useState<
    Record<number, StarterPathTranslationRow>
  >({});
  const [activePathSlug, setActivePathSlug] = useState<string | null>(null);
  const [highlightedResourceId, setHighlightedResourceId] = useState<number | null>(null);
  const [expandedCards, setExpandedCards] = useState<Record<number, boolean>>({});

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [flaggedIds, setFlaggedIds] = useState<Record<number, boolean>>({});
  const [liveStatus, setLiveStatus] = useState("");

  const currentLangMeta = useMemo(
    () => LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0],
    [lang]
  );
  const strings = UI_STRINGS[lang];

  // Keep <html lang dir> in sync immediately for genuine RTL Arabic support
  useEffect(() => {
    document.documentElement.lang = currentLangMeta.code;
    document.documentElement.dir = currentLangMeta.dir;
  }, [currentLangMeta]);

  // Fetch verified resources + starter paths + cached language translations from Serverless Postgres
  useEffect(() => {
    let cancelled = false;

    async function fetchHubData() {
      setLoading(true);
      setLoadError(null);
      try {
        const backend = getBackend();
        const [resResult, trResult, pathResult, pathTrResult] = await Promise.all([
          backend
            .from("resources")
            .select(
              "id, slug, org_name, category, address, city, county, state, phone, website_url, source_url, source_type, hours_summary, is_free, no_id_required, walk_in, languages_spoken, status, last_verified_at"
            )
            .eq("status", "verified")
            .order("id", { ascending: true }),
          backend
            .from("resource_translations")
            .select(
              "id, resource_id, lang, title, plain_summary, what_to_bring, how_to_start_steps"
            )
            .eq("lang", lang),
          backend
            .from("starter_paths")
            .select("id, slug, category, sort_order")
            .order("sort_order", { ascending: true }),
          backend
            .from("starter_path_translations")
            .select("id, starter_path_id, lang, title, subtitle, steps_json")
            .eq("lang", lang),
        ]);

        if (cancelled) return;

        if (resResult.error) {
          setLoadError(resResult.error.message || "Unable to load verified resources.");
          return;
        }

        const trMap: Record<number, ResourceTranslationRow> = {};
        for (const row of (trResult.data ?? []) as ResourceTranslationRow[]) {
          trMap[row.resource_id] = row;
        }

        const pTrMap: Record<number, StarterPathTranslationRow> = {};
        for (const row of (pathTrResult.data ?? []) as StarterPathTranslationRow[]) {
          pTrMap[row.starter_path_id] = row;
        }

        setResources((resResult.data ?? []) as ResourceRow[]);
        setTranslations(trMap);
        setStarterPaths((pathResult.data ?? []) as StarterPathRow[]);
        setPathTranslations(pTrMap);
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

    fetchHubData();
    return () => {
      cancelled = true;
    };
  }, [lang]);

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
    searchQuery.trim().length > 0;

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resources.filter((item) => {
      if (selectedCategory !== "all" && item.category !== selectedCategory) {
        return false;
      }
      if (selectedCounty !== "all" && item.county !== selectedCounty) {
        return false;
      }
      if (onlyNoId && !item.no_id_required) return false;
      if (onlyWalkIn && !item.walk_in) return false;
      if (onlyFree && !item.is_free) return false;

      if (q) {
        const tr = translations[item.id];
        const haystack = [
          item.org_name,
          item.city,
          item.county,
          item.address,
          item.hours_summary,
          item.category,
          item.no_id_required ? "no id بدون هوية sin id" : "",
          item.walk_in ? "walk in walk-in sin cita" : "",
          tr?.title ?? "",
          tr?.plain_summary ?? "",
          tr?.what_to_bring ?? "",
        ]
          .join(" ")
          .toLowerCase();
        // If user typed a ZIP or non-active language term, let highlighted universal hit still pass
        if (highlightedResourceId === item.id) return true;
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    resources,
    translations,
    selectedCategory,
    selectedCounty,
    onlyNoId,
    onlyWalkIn,
    onlyFree,
    searchQuery,
    highlightedResourceId,
  ]);

  function resetAllFilters() {
    setSelectedCategory("all");
    setSelectedCounty("all");
    setOnlyNoId(false);
    setOnlyWalkIn(false);
    setOnlyFree(false);
    setSearchQuery("");
    setActivePathSlug(null);
    setHighlightedResourceId(null);
  }

  function handleSelectUniversalHit(hit: UniversalSearchHit) {
    if (hit.entity_type === "starter_path") {
      const cat = hit.category as CategoryCode;
      setActivePathSlug(hit.slug);
      setSelectedCategory(cat);
      setSelectedCounty("all");
      setSearchQuery("");
      setHighlightedResourceId(null);
      document
        .getElementById("starter-paths-heading")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (hit.entity_type === "municipality") {
      setSelectedCounty(hit.county);
      setSelectedCategory("all");
      setSearchQuery("");
      setHighlightedResourceId(null);
      document
        .getElementById("directory-heading")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (hit.entity_type === "resource") {
      setSelectedCategory("all");
      setSelectedCounty("all");
      setOnlyNoId(false);
      setOnlyWalkIn(false);
      setOnlyFree(false);
      setSearchQuery("");
      setHighlightedResourceId(hit.entity_id);
      setExpandedCards((prev) => ({ ...prev, [hit.entity_id]: true }));
      window.setTimeout(() => {
        document
          .getElementById(`resource-card-${hit.entity_id}`)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 60);
    }
  }

  function handleMobileSearchTap() {
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 200);
  }

  async function handleCopyShare(item: ResourceRow, tr?: ResourceTranslationRow) {
    const text = [
      tr?.title ?? item.org_name,
      tr?.plain_summary ?? "",
      item.phone ? `Phone: ${item.phone}` : "",
      `Address: ${item.address}`,
      `Hours: ${item.hours_summary}`,
      `Source: ${item.source_url}`,
    ]
      .filter(Boolean)
      .join("\n");

    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: tr?.title ?? item.org_name,
          text,
          url: item.source_url,
        });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setLiveStatus(`${tr?.title ?? item.org_name}: ${strings.copiedNotice}`);
      window.setTimeout(() => setCopiedId(null), 2500);
    } catch {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedId(item.id);
        window.setTimeout(() => setCopiedId(null), 2500);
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
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-semibold text-emerald-100">
            {strings.anonymousBadge}
          </span>
          <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
            {strings.freeBadge}
          </span>
        </div>

        <h1 className="mt-3.5 max-w-3xl text-[clamp(1.45rem,1.05rem+2vw,2.25rem)] font-extrabold leading-tight tracking-tight">
          {strings.heroTitle}
        </h1>
        <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-teal-50/90 sm:text-base">
          {strings.heroSubtitle}
        </p>

        {/* Universal Cross-Language & ZIP Search */}
        <div className="no-print mt-5">
          <UniversalSearchBar
            lang={lang}
            strings={strings}
            query={searchQuery}
            onQueryChange={(q) => {
              setSearchQuery(q);
              setHighlightedResourceId(null);
            }}
            onSelectHit={handleSelectUniversalHit}
            inputRef={searchInputRef}
          />
        </div>
      </section>

      {/* Guided Starter Paths — horizontal swipe rail on mobile, 4-col grid on desktop */}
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
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex min-h-10 shrink-0 items-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition hover:bg-slate-50"
          >
            {strings.printChecklist}
          </button>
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
                  <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[0.7rem] font-semibold text-slate-700">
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
                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                  className="no-print mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-[#0b5d56] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#084742]"
                >
                  {strings.categories[path.category]}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Directory Filter Bar & Verified Cards */}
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

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="no-print min-h-9 rounded-lg px-2.5 text-xs font-semibold text-[#0b5d56] underline underline-offset-2"
            >
              {strings.clearFilters}
            </button>
          )}
        </div>

        {/* Mobile-friendly Filter Rail */}
        <div className="no-print mt-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-4">
          {/* Scrollable Category Chips */}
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
                  ? "min-h-10 shrink-0 rounded-full bg-slate-950 px-4 py-1.5 text-xs font-bold text-white"
                  : "min-h-10 shrink-0 rounded-full border border-slate-300 bg-slate-50 px-4 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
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
                      ? "min-h-10 shrink-0 rounded-full bg-[#0b5d56] px-4 py-1.5 text-xs font-bold text-white"
                      : "min-h-10 shrink-0 rounded-full border border-slate-300 bg-slate-50 px-4 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  }
                >
                  {strings.categories[cat]}
                </button>
              );
            })}
          </div>

          {/* County + Tactile Eligibility Pills */}
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <label htmlFor="county-filter" className="sr-only">
              {strings.allCounties}
            </label>
            <select
              id="county-filter"
              value={selectedCounty}
              onChange={(e) => setSelectedCounty(e.target.value)}
              className="min-h-10 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-900"
            >
              <option value="all">{strings.allCounties}</option>
              {APP_CONFIG.counties.map((county) => (
                <option key={county} value={county}>
                  {county} County
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-pressed={onlyNoId}
              onClick={() => setOnlyNoId((prev) => !prev)}
              className={
                onlyNoId
                  ? "min-h-10 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white"
                  : "min-h-10 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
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
                  ? "min-h-10 rounded-xl bg-sky-700 px-3 py-1.5 text-xs font-bold text-white"
                  : "min-h-10 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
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
                  ? "min-h-10 rounded-xl bg-[#0b5d56] px-3 py-1.5 text-xs font-bold text-white"
                  : "min-h-10 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              }
            >
              {strings.filterFree}
            </button>
          </div>
        </div>

        {/* Loading / Error / Cards */}
        {loading ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((skeleton) => (
              <div
                key={skeleton}
                className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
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
            <p className="font-bold">Backend Connection Notice</p>
            <p className="mt-1">{loadError}</p>
          </div>
        ) : filteredResources.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <p className="text-sm text-slate-700">{strings.emptyState}</p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-3 inline-flex min-h-10 items-center rounded-xl bg-[#0b5d56] px-4 py-2 text-xs font-bold text-white"
            >
              {strings.clearFilters}
            </button>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {filteredResources.map((item) => {
              const tr = translations[item.id];
              const isFlagged = Boolean(flaggedIds[item.id]);
              const isHighlighted = highlightedResourceId === item.id;
              const isExpanded = Boolean(expandedCards[item.id]);
              const accentClass = CATEGORY_ACCENT[item.category] ?? "border-s-teal-600";

              return (
                <article
                  key={item.id}
                  id={`resource-card-${item.id}`}
                  className={`flex flex-col justify-between rounded-2xl border border-slate-200 border-s-4 ${accentClass} bg-white p-4 shadow-xs transition sm:p-5 ${
                    isHighlighted ? "ring-2 ring-[#0b5d56] ring-offset-2" : ""
                  }`}
                >
                  <div>
                    {/* Location & Eligibility Badges */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[0.72rem] font-semibold text-slate-800">
                        {item.city} · {item.county}
                      </span>
                      {item.no_id_required && (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[0.72rem] font-semibold text-emerald-950">
                          {strings.noIdBadge}
                        </span>
                      )}
                      {item.walk_in && (
                        <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[0.72rem] font-semibold text-sky-950">
                          {strings.walkInBadge}
                        </span>
                      )}
                      {item.is_free && (
                        <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[0.72rem] font-semibold text-teal-950">
                          {strings.freeResourceBadge}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-2.5 text-base font-extrabold leading-snug text-slate-950 sm:text-lg">
                      {tr?.title ?? item.org_name}
                    </h3>
                    <p className="mt-0.5 text-xs font-medium text-slate-500">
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
                      <p className="mt-1 text-slate-600">{item.address}</p>
                    </div>

                    {/* Accessible Disclosure for What to Bring & 3 Steps */}
                    {(tr?.what_to_bring ||
                      (tr?.how_to_start_steps && tr.how_to_start_steps.length > 0)) && (
                      <div className="mt-2.5">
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
                          className="no-print inline-flex min-h-9 items-center gap-1.5 text-xs font-bold text-[#0b5d56] hover:underline"
                        >
                          <span>
                            {isExpanded ? strings.hideSteps : strings.showSteps}
                          </span>
                          <span aria-hidden="true">{isExpanded ? "▴" : "▾"}</span>
                        </button>

                        <div
                          id={`steps-panel-${item.id}`}
                          hidden={!isExpanded}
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
                      </div>
                    )}
                  </div>

                  {/* Thumb-friendly Primary Actions (44px+ targets on mobile) */}
                  <div className="mt-4 border-t border-slate-100 pt-3.5">
                    <div className="no-print grid grid-cols-2 gap-2">
                      {item.phone ? (
                        <a
                          href={`tel:${item.phone.replace(/[^\d+]/g, "")}`}
                          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0b5d56] px-3 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-[#084742]"
                        >
                          {strings.callAction} · {item.phone}
                        </a>
                      ) : (
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#0b5d56] px-3 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-[#084742]"
                        >
                          {strings.officialSource}
                        </a>
                      )}

                      <a
                        href={mapsUrl(item.address, item.org_name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 transition hover:bg-slate-50"
                      >
                        {strings.directionsAction}
                      </a>
                    </div>

                    <div className="no-print mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <div className="flex items-center gap-3">
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-8 items-center font-semibold text-slate-700 underline underline-offset-2 hover:text-[#0b5d56]"
                        >
                          {strings.officialSource}
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopyShare(item, tr)}
                          className="inline-flex min-h-8 items-center font-semibold text-slate-700 underline underline-offset-2 hover:text-[#0b5d56]"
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
                          className="min-h-8 font-medium text-slate-500 underline underline-offset-2 hover:text-red-700 disabled:text-emerald-700 disabled:no-underline"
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
        )}
      </section>
    </AppShell>
  );
}
