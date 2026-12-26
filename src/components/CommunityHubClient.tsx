"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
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
} from "@/lib/backend";
import { CrisisBanner } from "./CrisisBanner";

const CATEGORY_ORDER: CategoryCode[] = [
  "newcomer",
  "food",
  "addiction",
  "housing",
  "legal",
];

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

  // Sync <html lang="..." dir="rtl|ltr"> immediately for true Arabic RTL layout
  useEffect(() => {
    document.documentElement.lang = currentLangMeta.code;
    document.documentElement.dir = currentLangMeta.dir;
  }, [currentLangMeta]);

  // Load verified resources + starter paths + cached language translations from Serverless Postgres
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
          tr?.title ?? "",
          tr?.plain_summary ?? "",
          tr?.what_to_bring ?? "",
        ]
          .join(" ")
          .toLowerCase();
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
  ]);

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
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      setLiveStatus(`${tr?.title ?? item.org_name}: ${strings.copiedNotice}`);
      window.setTimeout(() => setCopiedId(null), 2500);
    } catch {
      setLiveStatus("Copy unavailable in this browser.");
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
    <div dir={currentLangMeta.dir} className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:rounded-md focus:bg-teal-800 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        {strings.skipToContent}
      </a>

      {/* Deterministic Crisis Safety Pin (Zero LLM) */}
      <CrisisBanner elevated={isCrisisElevated} strings={strings} />

      {/* Top Header & Instant 5-Language Switcher */}
      <header className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <Link
                href="/"
                className="text-xl font-extrabold tracking-tight text-teal-900"
              >
                {APP_CONFIG.name}
              </Link>
              <p className="text-xs font-medium text-slate-600">
                {APP_CONFIG.regionLabel} · {strings.tagline}
              </p>
            </div>
            <nav aria-label="Primary" className="flex items-center gap-2">
              <Link
                href="/submit"
                className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
              >
                {strings.navSubmit}
              </Link>
              <Link
                href="/verify"
                className="inline-flex min-h-9 items-center rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                {strings.navVerify}
              </Link>
            </nav>
          </div>

          <div
            role="group"
            aria-label="Language switcher"
            className="flex flex-wrap items-center gap-1.5"
          >
            {LANGUAGES.map((option) => {
              const active = option.code === lang;
              return (
                <button
                  key={option.code}
                  type="button"
                  lang={option.code}
                  aria-pressed={active}
                  onClick={() => setLang(option.code)}
                  className={
                    active
                      ? "min-h-9 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white shadow-xs"
                      : "min-h-9 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-100"
                  }
                >
                  {option.nativeName}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <div aria-live="polite" className="sr-only">
          {liveStatus}
        </div>

        {/* Hero */}
        <section className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-900 to-slate-900 p-6 text-white shadow-sm sm:p-8">
          <div className="flex flex-wrap gap-2">
            <span className="inline-flex items-center rounded-full bg-teal-500/25 px-3 py-1 text-xs font-semibold text-teal-100">
              {strings.anonymousBadge}
            </span>
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
              {strings.freeBadge}
            </span>
          </div>
          <h1 className="mt-4 max-w-3xl text-2xl font-extrabold leading-tight sm:text-3xl">
            {strings.heroTitle}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-teal-50/90 sm:text-base">
            {strings.heroSubtitle}
          </p>
        </section>

        {/* Guided Starter Paths */}
        <section className="mt-8" aria-labelledby="starter-paths-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="starter-paths-heading" className="text-xl font-bold text-slate-900">
                {strings.starterPathsTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-600">{strings.starterPathsSubtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
            >
              {strings.printChecklist}
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {starterPaths.map((path) => {
              const ptr = pathTranslations[path.id];
              const isSelected = activePathSlug === path.slug;
              return (
                <article
                  key={path.id}
                  className={
                    isSelected
                      ? "flex flex-col justify-between rounded-xl border-2 border-teal-700 bg-teal-50/60 p-4 shadow-xs"
                      : "flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-teal-400"
                  }
                >
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {ptr?.title ?? path.slug}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {ptr?.subtitle ?? ""}
                    </p>
                    {ptr?.steps_json && ptr.steps_json.length > 0 && (
                      <ol className="mt-3 list-decimal space-y-1.5 ps-4 text-xs text-slate-800">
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
                    }}
                    className="no-print mt-4 inline-flex min-h-9 w-full items-center justify-center rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800"
                  >
                    {strings.categories[path.category]}
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        {/* Directory Filters & Verified Resources */}
        <section className="mt-10" aria-labelledby="directory-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="directory-heading" className="text-xl font-bold text-slate-900">
              {strings.directoryTitle}
            </h2>
            <p className="text-xs font-medium text-slate-600">
              {filteredResources.length} / {resources.length}
            </p>
          </div>

          <div className="no-print mt-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="md:col-span-2">
                <label
                  htmlFor="resource-search"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {strings.searchLabel}
                </label>
                <input
                  id="resource-search"
                  type="search"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={strings.searchPlaceholder}
                  className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="county-filter"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {strings.allCounties}
                </label>
                <select
                  id="county-filter"
                  value={selectedCounty}
                  onChange={(e) => setSelectedCounty(e.target.value)}
                  className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="all">{strings.allCounties}</option>
                  {APP_CONFIG.counties.map((county) => (
                    <option key={county} value={county}>
                      {county} County
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Category Chips */}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={selectedCategory === "all"}
                onClick={() => {
                  setSelectedCategory("all");
                  setActivePathSlug(null);
                }}
                className={
                  selectedCategory === "all"
                    ? "min-h-9 rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white"
                    : "min-h-9 rounded-full border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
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
                        ? "min-h-9 rounded-full bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white"
                        : "min-h-9 rounded-full border border-slate-300 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    }
                  >
                    {strings.categories[cat]}
                  </button>
                );
              })}
            </div>

            {/* Eligibility Filters */}
            <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3">
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={onlyNoId}
                  onChange={(e) => setOnlyNoId(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-700"
                />
                {strings.filterNoId}
              </label>
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={onlyWalkIn}
                  onChange={(e) => setOnlyWalkIn(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-700"
                />
                {strings.filterWalkIn}
              </label>
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={onlyFree}
                  onChange={(e) => setOnlyFree(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-700"
                />
                {strings.filterFree}
              </label>
            </div>
          </div>

          {/* Loading / Error / Cards */}
          {loading ? (
            <div className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-center">
              <p className="text-sm font-medium text-slate-700">{strings.loadingDb}</p>
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="mt-6 rounded-xl border border-red-300 bg-red-50 p-6 text-sm text-red-900"
            >
              <p className="font-semibold">Backend Connection Notice</p>
              <p className="mt-1">{loadError}</p>
            </div>
          ) : filteredResources.length === 0 ? (
            <div className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              {strings.emptyState}
            </div>
          ) : (
            <div className="mt-6 grid gap-5 md:grid-cols-2">
              {filteredResources.map((item) => {
                const tr = translations[item.id];
                const isFlagged = Boolean(flaggedIds[item.id]);
                return (
                  <article
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                          {strings.categories[item.category]}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {item.city} · {item.county}
                        </span>
                        {item.no_id_required && (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                            {strings.noIdBadge}
                          </span>
                        )}
                        {item.walk_in && (
                          <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-900">
                            {strings.walkInBadge}
                          </span>
                        )}
                        {item.is_free && (
                          <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-900">
                            {strings.freeResourceBadge}
                          </span>
                        )}
                      </div>

                      <h3 className="mt-3 text-lg font-bold text-slate-900">
                        {tr?.title ?? item.org_name}
                      </h3>
                      <p className="text-xs font-medium text-slate-500">{item.org_name}</p>

                      <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
                        {tr?.plain_summary ?? item.hours_summary}
                      </p>

                      <dl className="mt-4 space-y-2 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-800">
                        <div>
                          <dt className="font-semibold text-slate-900">{strings.hoursLabel}</dt>
                          <dd className="mt-0.5">{item.hours_summary}</dd>
                        </div>
                        {tr?.what_to_bring && (
                          <div>
                            <dt className="font-semibold text-slate-900">
                              {strings.whatToBring}
                            </dt>
                            <dd className="mt-0.5">{tr.what_to_bring}</dd>
                          </div>
                        )}
                        {tr?.how_to_start_steps && tr.how_to_start_steps.length > 0 && (
                          <div>
                            <dt className="font-semibold text-slate-900">
                              {strings.howToStart}
                            </dt>
                            <dd className="mt-1">
                              <ol className="list-decimal space-y-1 ps-4">
                                {tr.how_to_start_steps.map((step, idx) => (
                                  <li key={idx}>{step}</li>
                                ))}
                              </ol>
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>

                    <div className="mt-4 border-t border-slate-100 pt-4">
                      <p className="text-xs text-slate-600">{item.address}</p>

                      <div className="no-print mt-3 flex flex-wrap gap-2">
                        {item.phone && (
                          <a
                            href={`tel:${item.phone.replace(/[^\d+]/g, "")}`}
                            className="inline-flex min-h-9 items-center rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-800"
                          >
                            {strings.callAction}: {item.phone}
                          </a>
                        )}
                        <a
                          href={mapsUrl(item.address, item.org_name)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                        >
                          {strings.directionsAction}
                        </a>
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                        >
                          {strings.officialSource}
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopyShare(item, tr)}
                          className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                        >
                          {copiedId === item.id ? strings.copiedNotice : strings.shareAction}
                        </button>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <span>
                          {strings.verifiedLabel}:{" "}
                          <strong className="font-semibold text-slate-700">
                            {formatVerifiedDate(item.last_verified_at, lang)}
                          </strong>
                        </span>
                        <button
                          type="button"
                          disabled={isFlagged}
                          onClick={() => handleFlagOutdated(item.id)}
                          className="no-print min-h-7 text-xs font-medium text-slate-600 underline underline-offset-2 hover:text-red-700 disabled:text-emerald-700 disabled:no-underline"
                        >
                          {isFlagged ? strings.flaggedThanks : strings.flagOutdated}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <footer className="no-print border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>{strings.footerNote}</p>
          <p>
            {APP_CONFIG.name} · MIT Open Source · AWS Amplify Gen 3 Basic ($0)
          </p>
        </div>
      </footer>
    </div>
  );
}
