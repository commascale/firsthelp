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
  darkSurface?: boolean;
  onNearMeTap?: () => void;
  locatingUser?: boolean;
}

export function UniversalSearchBar({
  lang,
  strings,
  query,
  searchIndex,
  onQueryChange,
  onSelectHit,
  inputRef,
  darkSurface = false,
  onNearMeTap,
  locatingUser = false,
}: UniversalSearchBarProps) {
  const internalRef = useRef<HTMLInputElement | null>(null);
  const resolvedInputRef = inputRef ?? internalRef;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [remoteHits, setRemoteHits] = useState<UniversalSearchHit[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const hasQuery = query.trim().length > 0;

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
    if (trimmed.length < 2) return;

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
    }, 110);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, lang]);

  const activeHits = useMemo(() => {
    if (!hasQuery) return [];
    const usableRemote = query.trim().length >= 2 ? remoteHits : [];
    if (usableRemote.length === 0) return instantHits;
    const merged: UniversalSearchHit[] = [];
    const seen = new Set<string>();
    for (const hit of [...usableRemote, ...instantHits]) {
      const key = `${hit.entity_type}:${hit.entity_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(hit);
    }
    return merged.slice(0, 18);
  }, [hasQuery, query, instantHits, remoteHits]);

  const isSearching = hasQuery && searchingRemote && activeHits.length === 0;

  const grouped = useMemo(() => {
    const locations = activeHits.filter((h) => h.entity_type === "municipality");
    const paths = activeHits.filter((h) => h.entity_type === "starter_path");
    const resources = activeHits.filter((h) => h.entity_type === "resource");
    const flat = [...locations, ...paths, ...resources];
    return { locations, paths, resources, flat };
  }, [activeHits]);

  const showResults = panelOpen && hasQuery;
  const clampedActiveIndex =
    activeIndex >= 0 && activeIndex < grouped.flat.length ? activeIndex : -1;

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && clampedActiveIndex < 0 && hasQuery) {
      setPanelOpen(false);
      setActiveIndex(-1);
      document
        .getElementById("directory-heading")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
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
          className="pointer-events-none absolute start-4 h-5 w-5 text-[#0b5d56]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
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
          className={`min-h-14 w-full rounded-2xl bg-white py-3.5 ps-12 text-base text-slate-950 transition placeholder:text-slate-400 focus:outline-none sm:text-[15px] ${
            darkSurface
              ? "border border-white/25 shadow-2xl ring-4 ring-white/10 focus:ring-amber-200/40"
              : "border border-teal-950/15 shadow-md focus:border-[#0b5d56] focus:ring-2 focus:ring-[#0b5d56]/20"
          } ${onNearMeTap ? "pe-28 sm:pe-32" : hasQuery ? "pe-12" : "pe-4 sm:pe-12"}`}
        />

        <div className="absolute end-2 flex items-center gap-1.5">
          {hasQuery && (
            <button
              type="button"
              onClick={() => {
                onQueryChange("");
                setRemoteHits([]);
                setActiveIndex(-1);
                resolvedInputRef.current?.focus();
              }}
              aria-label={strings.universalSearchClear}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              ✕
            </button>
          )}
          {onNearMeTap ? (
            <button
              type="button"
              disabled={locatingUser}
              onClick={onNearMeTap}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-50 px-3 text-xs font-semibold text-[#0b5d56] transition hover:bg-teal-100 disabled:opacity-60"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3m0 14v3M2 12h3m14 0h3" strokeLinecap="round" />
              </svg>
              <span>{locatingUser ? "..." : strings.nearMeAction}</span>
            </button>
          ) : !hasQuery ? (
            <kbd
              aria-hidden="true"
              className="pointer-events-none hidden rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-xs text-slate-500 sm:inline-block"
            >
              /
            </kbd>
          ) : null}
        </div>
      </div>

      {/* Compact quick-search suggestions */}
      <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span
          className={
            darkSurface
              ? "shrink-0 text-xs font-medium text-teal-100/80"
              : "shrink-0 text-xs text-slate-500"
          }
        >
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
            className={
              darkSurface
                ? "inline-flex min-h-8 shrink-0 items-center rounded-full border border-white/20 bg-white/10 px-3 text-xs font-medium text-white backdrop-blur-xs transition hover:bg-white/20"
                : "inline-flex min-h-9 shrink-0 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 sm:min-h-7"
            }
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
          className="absolute inset-x-0 top-full z-50 mt-2 max-h-[55dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 text-slate-900 shadow-2xl ring-1 ring-slate-950/5"
        >
          {isSearching ? (
            <p className="px-3 py-3 text-xs text-slate-500">
              {strings.universalSearchSearching}
            </p>
          ) : grouped.flat.length === 0 ? (
            <p className="px-3 py-3 text-xs text-slate-600">
              {strings.universalSearchEmpty}
            </p>
          ) : (
            <div className="space-y-3">
              {(
                [
                  { key: "locations", label: strings.searchGroupLocations, items: grouped.locations },
                  { key: "paths", label: strings.searchGroupPaths, items: grouped.paths },
                  { key: "resources", label: strings.searchGroupServices, items: grouped.resources },
                ] as const
              )
                .filter((g) => g.items.length > 0)
                .map((group) => (
                  <div key={group.key}>
                    <p className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {group.label}
                    </p>
                    <div className="space-y-0.5">
                      {group.items.map((hit) => {
                        const flatIdx = grouped.flat.indexOf(hit);
                        const isSelected = flatIdx === clampedActiveIndex;
                        const isDidYouMean = hit.match_hint.startsWith("Did you mean");
                        return (
                          <button
                            key={`${hit.entity_type}-${hit.entity_id}-${hit.slug}`}
                            id={`search-option-${flatIdx}`}
                            role="option"
                            aria-selected={isSelected}
                            type="button"
                            onClick={() => {
                              onSelectHit(hit);
                              setPanelOpen(false);
                              setActiveIndex(-1);
                            }}
                            className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-start transition ${
                              isSelected ? "bg-teal-50 ring-1 ring-teal-200" : "hover:bg-slate-50"
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span
                                aria-hidden="true"
                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                                  hit.entity_type === "municipality"
                                    ? "bg-teal-50 text-[#0b5d56]"
                                    : hit.entity_type === "starter_path"
                                      ? "bg-amber-50 text-amber-800"
                                      : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {hit.entity_type === "municipality" ? (
                                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
                                    <path d="M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10Z" />
                                    <circle cx="12" cy="11" r="2" />
                                  </svg>
                                ) : hit.entity_type === "starter_path" ? (
                                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
                                    <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8Z" strokeLinejoin="round" />
                                  </svg>
                                ) : (
                                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
                                    <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                                  </svg>
                                )}
                              </span>
                              <span className="min-w-0">
                                <span className="block text-sm font-semibold text-slate-950">
                                  {hit.title}
                                </span>
                                <span className="block text-xs text-slate-500 line-clamp-1">
                                  {hit.subtitle}
                                </span>
                              </span>
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                isDidYouMean
                                  ? "bg-amber-100 text-amber-950"
                                  : hit.entity_type === "municipality"
                                    ? "bg-teal-50 text-[#0b5d56]"
                                    : "text-slate-500"
                              }`}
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
