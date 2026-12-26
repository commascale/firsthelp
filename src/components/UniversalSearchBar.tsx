"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LangCode } from "@/lib/config";
import type { UIStrings } from "@/lib/i18n";
import { getBackend, type UniversalSearchHit } from "@/lib/backend";

interface UniversalSearchBarProps {
  lang: LangCode;
  strings: UIStrings;
  query: string;
  onQueryChange: (q: string) => void;
  onSelectHit: (hit: UniversalSearchHit) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export function UniversalSearchBar({
  lang,
  strings,
  query,
  onQueryChange,
  onSelectHit,
  inputRef,
}: UniversalSearchBarProps) {
  const internalRef = useRef<HTMLInputElement | null>(null);
  const resolvedInputRef = inputRef ?? internalRef;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [hits, setHits] = useState<UniversalSearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  // Desktop keyboard shortcut: press "/" outside inputs to jump straight to Universal Search
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        e.preventDefault();
        resolvedInputRef.current?.focus();
        setPanelOpen(true);
      } else if (e.key === "Escape") {
        setPanelOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [resolvedInputRef]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handlePointerDown(e: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setPanelOpen(false);
      }
    }
    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  const hasQuery = query.trim().length > 0;

  // Debounced PostgreSQL 17 Universal Search RPC (cross-language + ZIP + starter paths + services)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const backend = getBackend();
        const { data, error } = await backend.rpc("universal_search", {
          search_query: trimmed,
          target_lang: lang,
          max_results: 18,
        });
        if (!cancelled && !error) {
          setHits((data ?? []) as UniversalSearchHit[]);
        }
      } catch {
        if (!cancelled) setHits([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, lang]);

  const activeHits = useMemo(() => (hasQuery ? hits : []), [hasQuery, hits]);
  const isSearching = hasQuery && searching;

  const grouped = useMemo(() => {
    return {
      paths: activeHits.filter((h) => h.entity_type === "starter_path"),
      resources: activeHits.filter((h) => h.entity_type === "resource"),
      locations: activeHits.filter((h) => h.entity_type === "municipality"),
    };
  }, [activeHits]);

  const showResults = panelOpen && hasQuery;

  return (
    <div id="universal-search" ref={containerRef} className="relative">
      <label htmlFor="universal-search-input" className="sr-only">
        {strings.universalSearchLabel}
      </label>

      <div className="relative flex items-center">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="pointer-events-none absolute start-3.5 h-5 w-5 text-slate-500"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>

        <input
          ref={resolvedInputRef}
          id="universal-search-input"
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onFocus={() => setPanelOpen(true)}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setPanelOpen(true);
          }}
          placeholder={strings.universalSearchPlaceholder}
          className="min-h-12 w-full rounded-2xl border-2 border-slate-200 bg-white py-3 pe-16 ps-11 text-base text-slate-900 shadow-sm transition placeholder:text-slate-500 focus:border-[#0b5d56] sm:text-sm"
        />

        {hasQuery ? (
          <button
            type="button"
            onClick={() => {
              onQueryChange("");
              setHits([]);
              resolvedInputRef.current?.focus();
            }}
            aria-label={strings.universalSearchClear}
            className="absolute end-2.5 inline-flex min-h-9 min-w-9 items-center justify-center rounded-xl bg-slate-100 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
          >
            ✕
          </button>
        ) : (
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute end-3.5 hidden rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-[0.7rem] font-semibold text-slate-500 sm:inline-block"
          >
            /
          </kbd>
        )}
      </div>

      {/* 1-tap quick intent suggestions */}
      <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span className="shrink-0 text-xs font-medium text-teal-100/90">
          {strings.quickSearchesLabel}
        </span>
        {strings.quickSearches.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => {
              onQueryChange(chip);
              setPanelOpen(true);
            }}
            className="min-h-8 shrink-0 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white transition hover:bg-white/25"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Grouped Universal Search Results Popover */}
      {showResults && (
        <div
          role="region"
          aria-label="Search results"
          className="absolute inset-x-0 top-full z-40 mt-2 max-h-[65dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-xl"
        >
          {isSearching ? (
            <p className="px-3 py-4 text-xs font-medium text-slate-600">
              {strings.universalSearchSearching}
            </p>
          ) : activeHits.length === 0 ? (
            <p className="px-3 py-4 text-xs text-slate-600">
              {strings.universalSearchEmpty}
            </p>
          ) : (
            <div className="space-y-4">
              {grouped.paths.length > 0 && (
                <div>
                  <p className="px-2.5 text-[0.7rem] font-bold tracking-wide text-slate-500 uppercase">
                    {strings.searchGroupPaths}
                  </p>
                  <ul className="mt-1.5 space-y-1" role="list">
                    {grouped.paths.map((hit) => (
                      <li key={`path-${hit.entity_id}`}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectHit(hit);
                            setPanelOpen(false);
                          }}
                          className="flex min-h-11 w-full items-start justify-between gap-3 rounded-xl px-3 py-2 text-start transition hover:bg-teal-50"
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-bold text-slate-900">
                              {hit.title}
                            </span>
                            <span className="block text-xs text-slate-600 line-clamp-1">
                              {hit.subtitle}
                            </span>
                          </span>
                          <span className="shrink-0 rounded-full bg-teal-100 px-2 py-0.5 text-[0.68rem] font-semibold text-teal-900">
                            {hit.match_hint}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {grouped.resources.length > 0 && (
                <div>
                  <p className="px-2.5 text-[0.7rem] font-bold tracking-wide text-slate-500 uppercase">
                    {strings.searchGroupServices}
                  </p>
                  <ul className="mt-1.5 space-y-1" role="list">
                    {grouped.resources.map((hit) => (
                      <li key={`res-${hit.entity_id}`}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectHit(hit);
                            setPanelOpen(false);
                          }}
                          className="flex min-h-11 w-full items-start justify-between gap-3 rounded-xl px-3 py-2 text-start transition hover:bg-teal-50"
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-bold text-slate-900">
                              {hit.title}
                            </span>
                            <span className="block text-xs text-slate-600 line-clamp-1">
                              {hit.subtitle}
                            </span>
                          </span>
                          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[0.68rem] font-semibold text-slate-700">
                            {hit.match_hint}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {grouped.locations.length > 0 && (
                <div>
                  <p className="px-2.5 text-[0.7rem] font-bold tracking-wide text-slate-500 uppercase">
                    {strings.searchGroupLocations}
                  </p>
                  <ul className="mt-1.5 space-y-1" role="list">
                    {grouped.locations.map((hit) => (
                      <li key={`loc-${hit.entity_id}`}>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectHit(hit);
                            setPanelOpen(false);
                          }}
                          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-start transition hover:bg-teal-50"
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-bold text-slate-900">
                              {hit.title}
                            </span>
                            <span className="block text-xs text-slate-600">
                              {hit.subtitle}
                            </span>
                          </span>
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[0.68rem] font-semibold text-amber-950">
                            {hit.match_hint}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
