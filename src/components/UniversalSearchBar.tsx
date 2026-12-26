"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LangCode } from "@/lib/config";
import type { UIStrings } from "@/lib/i18n";
import { getBackend, type UniversalSearchHit } from "@/lib/backend";
import { searchHubIndex, type HubSearchIndex } from "@/lib/hubData";

interface UniversalSearchBarProps {
  lang: LangCode;
  strings: UIStrings;
  query: string;
  searchIndex: HubSearchIndex | null;
  onQueryChange: (q: string) => void;
  onSelectHit: (hit: UniversalSearchHit) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export function UniversalSearchBar({
  lang,
  strings,
  query,
  searchIndex,
  onQueryChange,
  onSelectHit,
  inputRef,
}: UniversalSearchBarProps) {
  const internalRef = useRef<HTMLInputElement | null>(null);
  const resolvedInputRef = inputRef ?? internalRef;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [remoteHits, setRemoteHits] = useState<UniversalSearchHit[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const hasQuery = query.trim().length > 0;

  // Desktop keyboard shortcut: "/" focuses Universal Search; Escape closes results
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
        setActiveIndex(-1);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [resolvedInputRef]);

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

  const instantHits = useMemo(() => {
    if (!hasQuery || !searchIndex) return [];
    return searchHubIndex(searchIndex, query, lang, 18);
  }, [searchIndex, hasQuery, query, lang]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed || searchIndex) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingRemote(true);
      try {
        const backend = getBackend();
        const { data, error } = await backend.rpc("universal_search", {
          search_query: trimmed,
          target_lang: lang,
          max_results: 18,
        });
        if (!cancelled && !error) {
          setRemoteHits((data ?? []) as UniversalSearchHit[]);
        }
      } catch {
        if (!cancelled) setRemoteHits([]);
      } finally {
        if (!cancelled) setSearchingRemote(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, lang, searchIndex]);

  const activeHits = useMemo(() => {
    if (!hasQuery) return [];
    return searchIndex ? instantHits : remoteHits;
  }, [hasQuery, searchIndex, instantHits, remoteHits]);

  const isSearching = hasQuery && !searchIndex && searchingRemote;

  const grouped = useMemo(() => {
    const paths = activeHits.filter((h) => h.entity_type === "starter_path");
    const resources = activeHits.filter((h) => h.entity_type === "resource");
    const locations = activeHits.filter((h) => h.entity_type === "municipality");
    const flat = [...paths, ...resources, ...locations];
    return { paths, resources, locations, flat };
  }, [activeHits]);

  const showResults = panelOpen && hasQuery;
  const clampedActiveIndex =
    activeIndex >= 0 && activeIndex < grouped.flat.length ? activeIndex : -1;

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!showResults || grouped.flat.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % grouped.flat.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev <= 0 ? grouped.flat.length - 1 : prev - 1
      );
    } else if (e.key === "Enter" && clampedActiveIndex >= 0) {
      e.preventDefault();
      const chosen = grouped.flat[clampedActiveIndex];
      if (chosen) {
        onSelectHit(chosen);
        setPanelOpen(false);
        setActiveIndex(-1);
      }
    }
  }

  return (
    <div id="universal-search" ref={containerRef} className="relative">
      <label htmlFor="universal-search-input" className="sr-only">
        {strings.universalSearchLabel}
      </label>

      <div aria-live="polite" className="sr-only">
        {showResults && !isSearching
          ? `${grouped.flat.length} search results available`
          : ""}
      </div>

      <div className="relative flex items-center">
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="pointer-events-none absolute start-3.5 h-5 w-5 text-slate-600"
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
          role="combobox"
          aria-expanded={showResults}
          aria-controls="universal-search-listbox"
          aria-autocomplete="list"
          aria-activedescendant={
            clampedActiveIndex >= 0
              ? `search-option-${clampedActiveIndex}`
              : undefined
          }
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onFocus={() => setPanelOpen(true)}
          onKeyDown={handleInputKeyDown}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setPanelOpen(true);
            setActiveIndex(-1);
          }}
          placeholder={strings.universalSearchPlaceholder}
          className={`min-h-12 w-full rounded-2xl border-2 border-slate-200 bg-white py-3 ps-11 text-base text-slate-900 shadow-sm transition placeholder:text-slate-500 focus:border-[#0b5d56] sm:text-sm ${
            hasQuery ? "pe-14" : "pe-4 sm:pe-12"
          }`}
        />

        {hasQuery ? (
          <button
            type="button"
            onClick={() => {
              onQueryChange("");
              setRemoteHits([]);
              setActiveIndex(-1);
              resolvedInputRef.current?.focus();
            }}
            aria-label={strings.universalSearchClear}
            className="absolute end-1.5 inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl bg-slate-100 px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
          >
            ✕
          </button>
        ) : (
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute end-3.5 hidden rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600 sm:inline-block"
          >
            /
          </kbd>
        )}
      </div>

      {/* 1-tap quick intent suggestions */}
      <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span className="shrink-0 text-xs font-medium text-teal-100">
          {strings.quickSearchesLabel}
        </span>
        {strings.quickSearches.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => {
              onQueryChange(chip);
              setPanelOpen(true);
              setActiveIndex(-1);
            }}
            className="min-h-10 shrink-0 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
          >
            {chip}
          </button>
        ))}
      </div>

      {showResults && (
        <div
          id="universal-search-listbox"
          role="listbox"
          aria-label="Search results"
          className="absolute inset-x-0 top-full z-40 mt-2 max-h-[65dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-xl"
        >
          {isSearching ? (
            <p className="px-3 py-4 text-xs font-medium text-slate-600">
              {strings.universalSearchSearching}
            </p>
          ) : grouped.flat.length === 0 ? (
            <p className="px-3 py-4 text-xs text-slate-600">
              {strings.universalSearchEmpty}
            </p>
          ) : (
            <div className="space-y-4">
              {(
                [
                  { key: "paths", label: strings.searchGroupPaths, items: grouped.paths, badgeClass: "bg-teal-100 text-teal-900" },
                  { key: "resources", label: strings.searchGroupServices, items: grouped.resources, badgeClass: "bg-slate-100 text-slate-800" },
                  { key: "locations", label: strings.searchGroupLocations, items: grouped.locations, badgeClass: "bg-amber-100 text-amber-950" },
                ] as const
              )
                .filter((g) => g.items.length > 0)
                .map((group) => (
                  <div key={group.key}>
                    <p className="px-2.5 text-xs font-bold tracking-wide text-slate-600 uppercase">
                      {group.label}
                    </p>
                    <div className="mt-1.5 space-y-1">
                      {group.items.map((hit) => {
                        const flatIdx = grouped.flat.indexOf(hit);
                        const isSelected = flatIdx === clampedActiveIndex;
                        return (
                          <button
                            key={`${hit.entity_type}-${hit.entity_id}`}
                            id={`search-option-${flatIdx}`}
                            role="option"
                            aria-selected={isSelected}
                            type="button"
                            onClick={() => {
                              onSelectHit(hit);
                              setPanelOpen(false);
                              setActiveIndex(-1);
                            }}
                            className={`flex min-h-11 w-full items-start justify-between gap-3 rounded-xl px-3 py-2 text-start transition ${
                              isSelected ? "bg-teal-100/80" : "hover:bg-teal-50"
                            }`}
                          >
                            <span className="min-w-0">
                              <span className="block text-sm font-bold text-slate-900">
                                {hit.title}
                              </span>
                              <span className="block text-xs text-slate-600 line-clamp-1">
                                {hit.subtitle}
                              </span>
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${group.badgeClass}`}
                            >
                              {hit.match_hint}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
