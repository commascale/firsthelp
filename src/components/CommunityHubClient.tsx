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
  type DirectoryQueryResult,
  type HubBundle,
  type MapPinRow,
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
import { formatShortDate } from "@/lib/formatters";
import { clearAreaPreference, readAreaPreference, writeAreaPreference } from "@/lib/areaPreference";
import { clearHelpPlanIds, readHelpPlanIds, writeHelpPlanIds } from "@/lib/helpPlan";
import { evaluateOpenNow } from "@/lib/hoursParser";
import { downloadEventIcs } from "@/lib/ics";
import { readOfflinePack, writeOfflinePack, type OfflineCountyPack } from "@/lib/offlinePack";
import { speakResourceText, stopSpeaking } from "@/lib/speech";
import { mapsDirectionUrl, safeExternalUrl, safeTelHref } from "@/lib/urlSafety";
import { AppShell } from "./AppShell";
import { CATEGORY_THEME, CategoryIcon } from "./CategoryVisuals";
import { CommunityCalendarView } from "./CommunityCalendarView";
import { CrisisBanner } from "./CrisisBanner";
import { LocationFilterPopover } from "./LocationFilterPopover";
import { ReportContentInline } from "./ReportContentInline";
import { UniversalSearchBar } from "./UniversalSearchBar";

const NationalResourceMap = dynamic(() => import("./NationalResourceMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[58dvh] min-h-[360px] items-center justify-center rounded-xl border border-slate-200 bg-white text-sm text-slate-600">
      Loading interactive national map...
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

function parseCsvParam(val: string | null): string[] {
  if (!val) return [];
  return Array.from(
    new Set(
      val
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
}

interface EdgeHintInfo {
  city: string | null;
  state: string | null;
  lat: number | null;
  lng: number | null;
}

interface CommunityHubClientProps {
  initialBundle?: HubBundle | null;
  initialQueryResult?: DirectoryQueryResult | null;
  initialEdgeHint?: EdgeHintInfo | null;
}

export function CommunityHubClient({
  initialBundle = null,
  initialQueryResult = null,
  initialEdgeHint = null,
}: CommunityHubClientProps) {
  const searchParams = useSearchParams();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scrollSentinelRef = useRef<HTMLDivElement | null>(null);
  const timersRef = useRef<number[]>([]);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const [lang, setLang] = useState<LangCode>(() => {
    const v = searchParams.get("lang");
    return v && VALID_LANGS.has(v) ? (v as LangCode) : "en";
  });
  const [viewMode, setViewMode] = useState<"list" | "map" | "calendar">(() => {
    const v = searchParams.get("view");
    if (v === "map" || v === "calendar") return v;
    return "list";
  });
  const [selectedCategory, setSelectedCategory] = useState<CategoryCode | "all">(() => {
    const v = searchParams.get("cat");
    return v && VALID_CATS.has(v) ? (v as CategoryCode) : "all";
  });

  // Multi-select geographic filters: State -> County -> City/Municipality
  const [selectedStates, setSelectedStates] = useState<string[]>(() =>
    parseCsvParam(searchParams.get("states")).map((s) => s.toUpperCase())
  );
  const [selectedCounties, setSelectedCounties] = useState<string[]>(() => {
    const multi = parseCsvParam(searchParams.get("counties"));
    if (multi.length > 0) return multi;
    const legacy = searchParams.get("county");
    return legacy && APP_CONFIG.counties.includes(legacy as (typeof APP_CONFIG.counties)[number])
      ? [legacy]
      : [];
  });
  const [selectedCities, setSelectedCities] = useState<string[]>(() =>
    parseCsvParam(searchParams.get("cities"))
  );
  const [radiusMiles, setRadiusMiles] = useState<number>(() => {
    const rawStr = searchParams.get("radius");
    const raw = rawStr !== null && rawStr !== "" ? Number(rawStr) : NaN;
    return [0, 10, 25, 50].includes(raw) ? raw : 25;
  });

  const [searchQuery, setSearchQuery] = useState(() => searchParams.get("q") ?? "");
  const deferredQuery = useDeferredValue(searchQuery);
  const [onlyNoId, setOnlyNoId] = useState(() => searchParams.get("noId") === "1");
  const [onlyWalkIn, setOnlyWalkIn] = useState(() => searchParams.get("walkIn") === "1");
  const [onlyFree, setOnlyFree] = useState(() => searchParams.get("free") === "1");
  const [onlyOpenNow, setOnlyOpenNow] = useState(() => searchParams.get("open") === "1");
  const [onlyHudPriority, setOnlyHudPriority] = useState(() => searchParams.get("hud") === "1");
  const [onlyEvents, setOnlyEvents] = useState(() => searchParams.get("events") === "1");
  const [showAllCards, setShowAllCards] = useState(false);

  const [bundle, setBundle] = useState<HubBundle | null>(initialBundle);
  const [loading, setLoading] = useState(!initialBundle);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [remoteResult, setRemoteResult] = useState<DirectoryQueryResult | null>(
    initialQueryResult
  );
  const [remoteLimit, setRemoteLimit] = useState(48);
  const [queryingRemote, setQueryingRemote] = useState(false);
  const [mapPins, setMapPins] = useState<MapPinRow[] | null>(null);
  const [lazyFacets, setLazyFacets] = useState<HubBundle["location_facets"]>(
    initialBundle?.location_facets && initialBundle.location_facets.length > 0
      ? initialBundle.location_facets
      : undefined
  );
  const facetsRequestedRef = useRef(Boolean(lazyFacets && lazyFacets.length > 0));
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(() =>
    initialEdgeHint?.lat != null && initialEdgeHint?.lng != null
      ? { lat: initialEdgeHint.lat, lng: initialEdgeHint.lng }
      : null
  );
  const [locatingUser, setLocatingUser] = useState(false);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);
  const [areaSource, setAreaSource] = useState<"none" | "saved" | "edge" | "gps" | "manual">(() =>
    initialEdgeHint ? "edge" : "none"
  );
  const [edgeHint, setEdgeHint] = useState<EdgeHintInfo | null>(initialEdgeHint);
  const ssrConsumedRef = useRef(Boolean(initialQueryResult));
  const initialHadUrlFiltersRef = useRef(
    Boolean(
      searchParams.get("states") ||
        searchParams.get("counties") ||
        searchParams.get("county") ||
        searchParams.get("cities") ||
        searchParams.get("q") ||
        searchParams.get("cat") ||
        searchParams.get("hud") ||
        searchParams.get("events")
    )
  );

  const [activePathSlug, setActivePathSlug] = useState<string | null>(null);
  const [highlightedResourceId, setHighlightedResourceId] = useState<number | null>(null);
  const [pinnedResource, setPinnedResource] = useState<ResourceRow | null>(null);
  const [expandedCards, setExpandedCards] = useState<Record<number, boolean>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const [offlinePack, setOfflinePack] = useState<OfflineCountyPack | null>(null);
  const [offlineSavedFlash, setOfflineSavedFlash] = useState(false);
  const [planCopied, setPlanCopied] = useState(false);
  const [reportingId, setReportingId] = useState<number | null>(null);
  const [reportResults, setReportResults] = useState<Record<number, string>>({});
  const [savedIds, setSavedIds] = useState<number[]>([]);
  const [liveStatus, setLiveStatus] = useState("");
  const [nowTick, setNowTick] = useState<Date | null>(null);

  const currentLangMeta = useMemo(
    () => LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0],
    [lang]
  );
  const strings = UI_STRINGS[lang];

  // Hydrate anonymous local Help Plan & client clock after mount (avoids SSR hydration mismatch)
  useEffect(() => {
    const t = window.setTimeout(() => {
      setSavedIds(readHelpPlanIds());
      setNowTick(new Date());
    }, 0);
    const interval = window.setInterval(() => setNowTick(new Date()), 60000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(interval);
    };
  }, []);

  // Persist active filters, search, view, and language to URL without polluting browser history
  useEffect(() => {
    const params = new URLSearchParams();
    if (lang !== "en") params.set("lang", lang);
    if (selectedCategory !== "all") params.set("cat", selectedCategory);
    if (selectedStates.length > 0) params.set("states", selectedStates.join(","));
    if (selectedCounties.length > 0) params.set("counties", selectedCounties.join(","));
    if (selectedCities.length > 0) params.set("cities", selectedCities.join(","));
    if (radiusMiles !== 25) params.set("radius", String(radiusMiles));
    if (searchQuery.trim()) params.set("q", searchQuery.trim());
    if (viewMode !== "list") params.set("view", viewMode);
    if (onlyNoId) params.set("noId", "1");
    if (onlyWalkIn) params.set("walkIn", "1");
    if (onlyFree) params.set("free", "1");
    if (onlyOpenNow) params.set("open", "1");
    if (onlyHudPriority) params.set("hud", "1");
    if (onlyEvents) params.set("events", "1");
    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [
    lang,
    selectedCategory,
    selectedStates,
    selectedCounties,
    selectedCities,
    radiusMiles,
    searchQuery,
    viewMode,
    onlyNoId,
    onlyWalkIn,
    onlyFree,
    onlyOpenNow,
    onlyHudPriority,
    onlyEvents,
  ]);

  useEffect(() => {
    document.documentElement.lang = currentLangMeta.code;
    document.documentElement.dir = currentLangMeta.dir;
    return () => {
      document.documentElement.lang = "en";
      document.documentElement.dir = "ltr";
    };
  }, [currentLangMeta]);

  useEffect(() => {
    const sentinel = scrollSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setShowBackToTop(!entry.isIntersecting);
      },
      { threshold: 0 }
    );
    obs.observe(sentinel);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      stopSpeaking();
      for (const id of timers) window.clearTimeout(id);
    };
  }, []);

  useEffect(() => {
    stopSpeaking();
  }, [lang]);

  useEffect(() => {
    const existingPack = readOfflinePack();
    if (existingPack) {
      const id = window.setTimeout(() => setOfflinePack(existingPack), 0);
      timersRef.current.push(id);
    }
  }, []);

  // Privacy-first 3-tier first-load location relevance (never overrides explicit URL filters):
  // 1) Device-only remembered area (wiped on Quick Exit)
  // 2) Anonymous AWS CloudFront edge geo hint (/api/geo — zero external API, zero IP logging)
  // 3) Graceful 1-tap GPS / Location prompt if neither is available
  useEffect(() => {
    if (initialHadUrlFiltersRef.current) return;
    let cancelled = false;

    const saved = readAreaPreference();
    if (saved) {
      const id = window.setTimeout(() => {
        if (cancelled) return;
        setSelectedStates(saved.states);
        setSelectedCounties(saved.counties);
        setSelectedCities(saved.cities);
        setUserCoords(null);
        setAreaSource("saved");
      }, 0);
      timersRef.current.push(id);
      return () => {
        cancelled = true;
      };
    }

    // If SSR already read AWS CloudFront edge geo headers (0ms), skip the client /api/geo roundtrip completely!
    if (initialEdgeHint) {
      if (!initialEdgeHint.lat && initialEdgeHint.state) {
        const id = window.setTimeout(() => {
          if (!cancelled && initialEdgeHint.state) {
            setSelectedStates([initialEdgeHint.state]);
          }
        }, 0);
        timersRef.current.push(id);
      }
      return () => {
        cancelled = true;
      };
    }

    async function fetchEdgeGeoHint() {
      try {
        let data: {
          detected?: boolean;
          state?: string | null;
          city?: string | null;
          lat?: number | null;
          lng?: number | null;
        } | null = null;

        // Reuse CloudFront edge hint within the same browser session (~90% fewer /api/geo calls;
        // sessionStorage is wiped automatically on Quick Exit).
        try {
          const cached = window.sessionStorage.getItem("firsthelp_edge_geo_v1");
          if (cached) data = JSON.parse(cached);
        } catch {
          // Ignore sessionStorage errors in restricted browsers
        }

        if (!data) {
          const res = await fetch("/api/geo", { cache: "no-store" });
          if (!res.ok || cancelled) return;
          data = await res.json();
          try {
            window.sessionStorage.setItem("firsthelp_edge_geo_v1", JSON.stringify(data));
          } catch {
            // Ignore quota errors
          }
        }

        if (cancelled || !data?.detected) return;
        setEdgeHint({
          city: data.city ?? null,
          state: data.state ?? null,
          lat: typeof data.lat === "number" ? data.lat : null,
          lng: typeof data.lng === "number" ? data.lng : null,
        });
        if (typeof data.lat === "number" && typeof data.lng === "number") {
          setUserCoords({ lat: data.lat, lng: data.lng });
          setAreaSource("edge");
        } else if (data.state) {
          setSelectedStates([data.state]);
          setAreaSource("edge");
        }
      } catch {
        // Ignore offline/network errors gracefully
      }
    }

    fetchEdgeGeoHint();
    return () => {
      cancelled = true;
    };
  }, [initialEdgeHint]);

  const ensureLocationFacets = useCallback(() => {
    if (facetsRequestedRef.current) return;
    facetsRequestedRef.current = true;
    fetch("/api/facets")
      .then((res) => (res.ok ? res.json() : []))
      .then((rows) => {
        if (Array.isArray(rows) && rows.length > 0) {
          setLazyFacets(rows);
        } else {
          facetsRequestedRef.current = false;
        }
      })
      .catch(() => {
        facetsRequestedRef.current = false;
      });
  }, []);

  // Low-priority idle prefetch of 3,338 location facets AFTER first paint so Location dropdown opens in 0ms
  useEffect(() => {
    if (facetsRequestedRef.current) return;
    const id = window.setTimeout(() => ensureLocationFacets(), 1200);
    return () => window.clearTimeout(id);
  }, [ensureLocationFacets]);

  useEffect(() => {
    if (initialBundle) {
      writeCachedBundle(initialBundle);
      return;
    }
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

  // Lazy-load missing language translations for ALL currently loaded resources (including pinned search/map hits!)
  useEffect(() => {
    if (!bundle) return;
    const neededIds = Array.from(
      new Set([
        ...bundle.resources.map((r) => r.id),
        ...(pinnedResource ? [pinnedResource.id] : []),
      ])
    );
    if (neededIds.length === 0) return;

    const existingForLang = new Set(
      bundle.translations.filter((t) => t.lang === lang).map((t) => t.resource_id)
    );
    const missingIds = neededIds.filter((id) => !existingForLang.has(id));
    if (missingIds.length === 0) return;

    let cancelled = false;
    async function loadLangTranslations() {
      try {
        const backend = getBackend();
        const { data } = await backend.rpc("get_hub_translations", {
          p_lang: lang,
          p_ids: missingIds,
        });
        if (cancelled || !Array.isArray(data) || data.length === 0) return;
        const incoming = data as ResourceTranslationRow[];
        setBundle((prev) => {
          if (!prev) return prev;
          const haveKeys = new Set(
            prev.translations.map((t) => `${t.resource_id}:${t.lang}`)
          );
          const fresh = incoming.filter(
            (t) => !haveKeys.has(`${t.resource_id}:${t.lang}`)
          );
          if (fresh.length === 0) return prev;
          const next = { ...prev, translations: [...prev.translations, ...fresh] };
          writeCachedBundle(next);
          return next;
        });
      } catch {
        // Fallback to English translations already present in bundle
      }
    }
    loadLangTranslations();
    return () => {
      cancelled = true;
    };
  }, [bundle, lang, pinnedResource]);

  const searchIndex = useMemo(
    () => (bundle ? buildHubSearchIndex(bundle) : null),
    [bundle]
  );

  const hasLocationFilter =
    selectedStates.length > 0 ||
    selectedCounties.length > 0 ||
    selectedCities.length > 0;

  const hasActiveFilters =
    selectedCategory !== "all" ||
    hasLocationFilter ||
    onlyNoId ||
    onlyWalkIn ||
    onlyFree ||
    onlyOpenNow ||
    onlyHudPriority ||
    onlyEvents ||
    userCoords !== null ||
    searchQuery.trim().length > 0;

  const shouldQueryRemote = hasActiveFilters || showAllCards || remoteLimit > 48;
  const activeRemoteResult = shouldQueryRemote ? remoteResult : null;

  const resources = useMemo(() => {
    if (activeRemoteResult) return activeRemoteResult.resources;
    return bundle?.resources ?? [];
  }, [activeRemoteResult, bundle]);

  const starterPaths = useMemo(() => bundle?.starter_paths ?? [], [bundle]);
  const spotlightEvents = useMemo(() => {
    const source = bundle?.resources ?? [];
    const sorted = source
      .filter((r) => r.is_event)
      .sort((a, b) => {
        const aT = a.event_starts_at ? new Date(a.event_starts_at).getTime() : Number.MAX_SAFE_INTEGER;
        const bT = b.event_starts_at ? new Date(b.event_starts_at).getTime() : Number.MAX_SAFE_INTEGER;
        return aT - bT;
      });
    // Pick up to 3 upcoming events across distinct states so the national spotlight feels genuinely nationwide
    const picked: ResourceRow[] = [];
    const seenStates = new Set<string>();
    for (const ev of sorted) {
      if (picked.length >= 3) break;
      if (seenStates.has(ev.state)) continue;
      seenStates.add(ev.state);
      picked.push(ev);
    }
    return picked.length >= 3 ? picked : sorted.slice(0, 3);
  }, [bundle]);

  const translations = useMemo(() => {
    const map: Record<number, ResourceTranslationRow> = {};
    if (bundle) {
      for (const row of bundle.translations) {
        if (row.lang === lang || (!map[row.resource_id] && row.lang === "en")) {
          map[row.resource_id] = row;
        }
      }
    }
    if (activeRemoteResult) {
      for (const row of activeRemoteResult.translations) {
        if (row.lang === lang || (!map[row.resource_id] && row.lang === "en")) {
          map[row.resource_id] = row;
        }
      }
    }
    return map;
  }, [bundle, activeRemoteResult, lang]);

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

  const openStatusMap = useMemo(() => {
    const map: Record<number, { isOpen: boolean; label: string }> = {};
    if (!nowTick) return map;
    for (const r of resources) {
      map[r.id] = evaluateOpenNow(r, nowTick);
    }
    return map;
  }, [resources, nowTick]);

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

  // Query all 3,587+ resources directly in Serverless PostgreSQL 17 whenever filters, search, or pagination change
  useEffect(() => {
    if (!shouldQueryRemote) return;
    if (ssrConsumedRef.current) {
      ssrConsumedRef.current = false;
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setQueryingRemote(true);
      try {
        const backend = getBackend();
        const { data, error } = await backend.rpc("query_directory_resources", {
          p_lang: lang,
          p_states: selectedStates.length > 0 ? selectedStates : null,
          p_counties: selectedCounties.length > 0 ? selectedCounties : null,
          p_cities: selectedCities.length > 0 ? selectedCities : null,
          p_category: selectedCategory !== "all" ? selectedCategory : null,
          p_query: deferredQuery.trim() || null,
          p_no_id: onlyNoId,
          p_walk_in: onlyWalkIn,
          p_free: onlyFree,
          p_hud: onlyHudPriority,
          p_events: onlyEvents,
          p_ids: null,
          p_limit: remoteLimit,
          p_offset: 0,
          p_lat: userCoords?.lat ?? null,
          p_lng: userCoords?.lng ?? null,
          p_radius_miles: radiusMiles,
        });
        if (!cancelled && !error && data) {
          setRemoteResult(data as DirectoryQueryResult);
        }
      } catch {
        // Fallback transparently to saved offline county pack if device has zero signal
        const saved = readOfflinePack();
        if (!cancelled && saved && saved.resources.length > 0) {
          setRemoteResult({
            total_count: saved.resources.length,
            resources: saved.resources,
            translations: saved.translations,
          });
          setLiveStatus(`Offline mode: loaded ${saved.resources.length} saved listings (${saved.label}).`);
        }
      } finally {
        if (!cancelled) setQueryingRemote(false);
      }
    }, deferredQuery.trim() ? 160 : 20);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    shouldQueryRemote,
    lang,
    selectedStates,
    selectedCounties,
    selectedCities,
    selectedCategory,
    deferredQuery,
    onlyNoId,
    onlyWalkIn,
    onlyFree,
    onlyHudPriority,
    onlyEvents,
    remoteLimit,
    userCoords,
    radiusMiles,
  ]);

  // Stream compact Canvas map pins across ALL 3,005+ US counties whenever Map view is active
  useEffect(() => {
    if (viewMode !== "map") return;
    let cancelled = false;
    async function loadPins() {
      try {
        const backend = getBackend();
        const { data, error } = await backend.rpc("get_directory_map_pins", {
          p_states: selectedStates.length > 0 ? selectedStates : null,
          p_counties: selectedCounties.length > 0 ? selectedCounties : null,
          p_cities: selectedCities.length > 0 ? selectedCities : null,
          p_category: selectedCategory !== "all" ? selectedCategory : null,
          p_query: deferredQuery.trim() || null,
          p_no_id: onlyNoId,
          p_walk_in: onlyWalkIn,
          p_free: onlyFree,
          p_hud: onlyHudPriority,
          p_events: onlyEvents,
          p_radius_miles: radiusMiles,
        });
        if (!cancelled && !error && Array.isArray(data)) {
          setMapPins(data as MapPinRow[]);
        }
      } catch {
        // Fallback to loaded resources if offline
      }
    }
    loadPins();
    return () => {
      cancelled = true;
    };
  }, [
    viewMode,
    selectedStates,
    selectedCounties,
    selectedCities,
    selectedCategory,
    deferredQuery,
    onlyNoId,
    onlyWalkIn,
    onlyFree,
    onlyHudPriority,
    onlyEvents,
    radiusMiles,
  ]);

  const filteredResources = useMemo(() => {
    if (activeRemoteResult) {
      if (onlyOpenNow && nowTick) {
        return activeRemoteResult.resources.filter((item) => openStatusMap[item.id]?.isOpen);
      }
      return activeRemoteResult.resources;
    }
    const q = deferredQuery.trim();
    return resources.filter((item) => {
      if (selectedCategory !== "all" && item.category !== selectedCategory) return false;
      if (
        selectedStates.length > 0 &&
        !selectedStates.includes((item.state || "MI").toUpperCase())
      ) {
        return false;
      }
      if (selectedCounties.length > 0 && !selectedCounties.includes(item.county)) {
        return false;
      }
      if (selectedCities.length > 0 && !selectedCities.includes(item.city)) {
        return false;
      }
      if (onlyNoId && !item.no_id_required) return false;
      if (onlyWalkIn && !item.walk_in) return false;
      if (onlyFree && !item.is_free) return false;
      if (onlyOpenNow && nowTick && !openStatusMap[item.id]?.isOpen) return false;
      if (onlyHudPriority && item.hud_need_tier !== "high_priority") return false;
      if (onlyEvents && !item.is_event) return false;

      if (q && searchIndex) {
        if (highlightedResourceId === item.id) return true;
        return resourceMatchesQuery(searchIndex, item, q).matched;
      }
      return true;
    });
  }, [
    activeRemoteResult,
    resources,
    selectedCategory,
    selectedStates,
    selectedCounties,
    selectedCities,
    onlyNoId,
    onlyWalkIn,
    onlyFree,
    onlyOpenNow,
    onlyHudPriority,
    nowTick,
    openStatusMap,
    onlyEvents,
    deferredQuery,
    searchIndex,
    highlightedResourceId,
  ]);

  const totalMatchingCount = useMemo(() => {
    if (activeRemoteResult) {
      return onlyOpenNow ? filteredResources.length : activeRemoteResult.total_count;
    }
    if (!hasActiveFilters && bundle?.stats?.total_resources) {
      return bundle.stats.total_resources;
    }
    return filteredResources.length;
  }, [activeRemoteResult, onlyOpenNow, filteredResources.length, hasActiveFilters, bundle]);

  const visibleResources = useMemo(() => {
    const base =
      showAllCards || hasActiveFilters || highlightedResourceId !== null
        ? filteredResources
        : filteredResources.slice(0, INITIAL_VISIBLE_CARDS);
    const hasExplicitFilter =
      selectedCategory !== "all" ||
      hasLocationFilter ||
      onlyNoId ||
      onlyWalkIn ||
      onlyFree ||
      onlyOpenNow ||
      onlyHudPriority ||
      onlyEvents ||
      searchQuery.trim().length > 0;
    if (!pinnedResource || hasExplicitFilter) return base;
    return [pinnedResource, ...base.filter((r) => r.id !== pinnedResource.id)];
  }, [
    filteredResources,
    showAllCards,
    hasActiveFilters,
    highlightedResourceId,
    pinnedResource,
    selectedCategory,
    hasLocationFilter,
    onlyNoId,
    onlyWalkIn,
    onlyFree,
    onlyOpenNow,
    onlyHudPriority,
    onlyEvents,
    searchQuery,
  ]);

  const savedResources = useMemo(() => {
    if (savedIds.length === 0) return [];
    const byId = new Map(resources.map((r) => [r.id, r]));
    return savedIds.map((id) => byId.get(id)).filter((r): r is ResourceRow => Boolean(r));
  }, [resources, savedIds]);

  const guideHref = useMemo(() => {
    const params = new URLSearchParams();
    params.set("lang", lang);
    if (selectedCounties.length > 0) params.set("counties", selectedCounties.join(","));
    if (selectedCities.length > 0) params.set("cities", selectedCities.join(","));
    if (selectedCategory !== "all") params.set("cat", selectedCategory);
    return `/guide?${params.toString()}`;
  }, [lang, selectedCounties, selectedCities, selectedCategory]);

  function resetAllFilters() {
    setSelectedCategory("all");
    setSelectedStates([]);
    setSelectedCounties([]);
    setSelectedCities([]);
    setRadiusMiles(25);
    setOnlyNoId(false);
    setOnlyWalkIn(false);
    setOnlyFree(false);
    setOnlyOpenNow(false);
    setOnlyHudPriority(false);
    setOnlyEvents(false);
    setSearchQuery("");
    setActivePathSlug(null);
    setHighlightedResourceId(null);
    setPinnedResource(null);
    setShowAllCards(false);
    setRemoteLimit(48);
    setRemoteResult(null);
    setUserCoords(null);
    setAreaSource("none");
    setGeoMessage(null);
    clearAreaPreference();
  }

  function handleUserStatesChange(next: string[]) {
    setSelectedStates(next);
    if (areaSource === "edge" && next.length > 0) setUserCoords(null);
    setAreaSource(next.length > 0 || selectedCounties.length > 0 || selectedCities.length > 0 ? "manual" : "none");
    writeAreaPreference({ states: next, counties: selectedCounties, cities: selectedCities });
  }

  function handleUserCountiesChange(next: string[]) {
    setSelectedCounties(next);
    if (areaSource === "edge" && next.length > 0) setUserCoords(null);
    setAreaSource(selectedStates.length > 0 || next.length > 0 || selectedCities.length > 0 ? "manual" : "none");
    writeAreaPreference({ states: selectedStates, counties: next, cities: selectedCities });
  }

  function handleUserCitiesChange(next: string[]) {
    setSelectedCities(next);
    if (areaSource === "edge" && next.length > 0) setUserCoords(null);
    setAreaSource(selectedStates.length > 0 || selectedCounties.length > 0 || next.length > 0 ? "manual" : "none");
    writeAreaPreference({ states: selectedStates, counties: selectedCounties, cities: next });
  }

  function handleClearLocations() {
    setSelectedStates([]);
    setSelectedCounties([]);
    setSelectedCities([]);
    setAreaSource(userCoords ? (edgeHint ? "edge" : "gps") : "none");
    clearAreaPreference();
  }

  function handleToggleNearMe() {
    if (userCoords && areaSource === "gps") {
      setUserCoords(null);
      setAreaSource("none");
      setGeoMessage(null);
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoMessage("Location lookup is not available in this browser — use the Location filter or search by ZIP.");
      return;
    }
    setLocatingUser(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        setAreaSource("gps");
        setLocatingUser(false);
        setLiveStatus("Sorted directory by closest verified help.");
      },
      () => {
        setLocatingUser(false);
        setGeoMessage("Location permission declined — search any city, county, or ZIP code instead.");
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  }

  function toggleSavedResource(resourceId: number) {
    setSavedIds((prev) => {
      const next = prev.includes(resourceId)
        ? prev.filter((id) => id !== resourceId)
        : [...prev, resourceId];
      writeHelpPlanIds(next);
      return next;
    });
  }

  async function handleCopyHelpPlan() {
    if (savedResources.length === 0) return;
    const lines = [
      `${APP_CONFIG.name} — ${APP_CONFIG.regionLabel}`,
      "",
      ...savedResources.map((item, idx) => {
        const tr = translations[item.id];
        return [
          `${idx + 1}. ${tr?.title ?? item.org_name}`,
          item.phone ? `   ${strings.callAction}: ${item.phone}` : "",
          `   ${item.is_confidential_location ? strings.confidentialNote : item.address}`,
          `   ${strings.hoursLabel}: ${item.hours_summary}`,
        ]
          .filter(Boolean)
          .join("\n");
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setPlanCopied(true);
      setLiveStatus("Saved help plan copied to clipboard.");
      const id = window.setTimeout(() => setPlanCopied(false), 2500);
      timersRef.current.push(id);
    } catch {
      setLiveStatus("Copy unavailable in this browser.");
    }
  }

  const jumpToResourceCard = useCallback(
    async (resourceId: number) => {
      setViewMode("list");
      setSelectedCategory("all");
      setSelectedStates([]);
      setSelectedCounties([]);
      setSelectedCities([]);
      setOnlyNoId(false);
      setOnlyWalkIn(false);
      setOnlyFree(false);
      setOnlyOpenNow(false);
      setOnlyHudPriority(false);
      setOnlyEvents(false);
      setSearchQuery("");
      setShowAllCards(false);
      setRemoteResult(null);
      if (areaSource === "edge") {
        setUserCoords(null);
        setAreaSource("none");
      }
      setHighlightedResourceId(resourceId);
      setExpandedCards((prev) => ({ ...prev, [resourceId]: true }));

      // Ensure the selected resource (from any of the 3,587 nationwide) is loaded & pinned at top of view
      const existing =
        (bundle?.resources ?? []).find((r) => r.id === resourceId) ??
        (remoteResult?.resources ?? []).find((r) => r.id === resourceId) ??
        null;

      if (existing) {
        setPinnedResource(existing);
      } else {
        try {
          const backend = getBackend();
          const { data } = await backend.rpc("query_directory_resources", {
            p_lang: lang,
            p_ids: [resourceId],
            p_limit: 1,
            p_offset: 0,
          });
          const res = data as DirectoryQueryResult | null;
          if (res && res.resources.length > 0) {
            const target = res.resources[0];
            setPinnedResource(target);
            setBundle((prev) =>
              prev
                ? {
                    ...prev,
                    resources: [
                      target,
                      ...prev.resources.filter((r) => r.id !== resourceId),
                    ],
                    translations: [...res.translations, ...prev.translations],
                  }
                : prev
            );
          }
        } catch {
          // Ignore if offline
        }
      }

      const id = window.setTimeout(() => {
        const card = document.getElementById(`resource-card-${resourceId}`);
        if (card) {
          card.scrollIntoView({ behavior: "auto", block: "center" });
          card.focus();
        }
      }, 140);
      timersRef.current.push(id);
    },
    [bundle, remoteResult, lang, areaSource]
  );

  const handleSelectUniversalHit = useCallback(
    (hit: UniversalSearchHit) => {
      if (hit.entity_type === "starter_path") {
        const cat = hit.category as CategoryCode;
        setViewMode("list");
        setActivePathSlug(hit.slug);
        setSelectedCategory(cat);
        setSelectedCounties([]);
        setSelectedCities([]);
        setSearchQuery("");
        setHighlightedResourceId(null);
        document
          .getElementById("starter-paths-heading")
          ?.scrollIntoView({ behavior: "auto", block: "start" });
        return;
      }

      if (hit.entity_type === "municipality") {
        const stateMatch = hit.title.match(/,\s*([A-Z]{2})$/) ?? hit.match_hint.match(/,\s*([A-Z]{2})$/);
        const cityName = (hit.city || hit.title.split(",")[0] || "").trim();
        if (areaSource === "edge") setUserCoords(null);
        setAreaSource("manual");
        setSelectedStates(stateMatch ? [stateMatch[1]] : []);
        setSelectedCounties([]);
        setSelectedCities(cityName ? [cityName] : []);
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
    [jumpToResourceCard, areaSource]
  );

  function handleMobileSearchTap() {
    window.scrollTo({ top: 0, behavior: "auto" });
    const id = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 120);
    timersRef.current.push(id);
  }

  function handleSaveCountyOffline() {
    const labelParts = [
      selectedCities.length > 0 ? selectedCities.join(", ") : "",
      selectedCounties.length > 0 ? `${selectedCounties.join(", ")} County` : "",
      selectedStates.length > 0 ? selectedStates.join(", ") : "",
    ].filter(Boolean);
    const label = labelParts.length > 0 ? labelParts.join(" · ") : "Current view";
    const toSave = filteredResources.slice(0, 120);
    const idSet = new Set(toSave.map((r) => r.id));
    const trList = Object.values(translations).filter((t) => idSet.has(t.resource_id));
    const pack: OfflineCountyPack = {
      label,
      lang,
      savedAt: new Date().toISOString(),
      resources: toSave,
      translations: trList,
    };
    if (writeOfflinePack(pack)) {
      setOfflinePack(pack);
      setOfflineSavedFlash(true);
      setLiveStatus(`Saved ${toSave.length} listings for offline access (${label}).`);
      const id = window.setTimeout(() => setOfflineSavedFlash(false), 3000);
      timersRef.current.push(id);
    }
  }

  function handleListenCard(item: ResourceRow, tr?: ResourceTranslationRow) {
    if (speakingId === item.id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    const text = [
      tr?.title ?? item.org_name,
      tr?.plain_summary ?? "",
      item.is_confidential_location ? strings.confidentialNote : item.address,
      item.phone ? `${strings.callAction}: ${item.phone}` : "",
      `${strings.hoursLabel}: ${item.hours_summary}`,
    ]
      .filter(Boolean)
      .join(". ");
    setSpeakingId(item.id);
    const started = speakResourceText(text, lang, () => setSpeakingId(null));
    if (!started) {
      setSpeakingId(null);
      setLiveStatus("Voice read-aloud is not supported in this browser.");
    }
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

  function handleReportSubmitted(resourceId: number, summary: string, autoPaused: boolean) {
    setReportingId(null);
    setReportResults((prev) => ({ ...prev, [resourceId]: summary }));
    setLiveStatus(summary);
    if (autoPaused) {
      // Remove auto-paused listing immediately from local view so safety action is visible at once
      setBundle((prev) =>
        prev
          ? { ...prev, resources: prev.resources.filter((r) => r.id !== resourceId) }
          : prev
      );
    }
  }

  return (
    <AppShell
      lang={lang}
      onLangChange={setLang}
      onMobileSearchTap={handleMobileSearchTap}
      topBanner={<CrisisBanner elevated={isCrisisElevated} strings={strings} />}
      fullBleedMain
    >
      <div aria-live="polite" className="sr-only">
        {liveStatus}
      </div>
      <div ref={scrollSentinelRef} aria-hidden="true" className="h-px w-full" />

      {/* BAND 1: Signature Deep Forest-Emerald Atmospheric Hero */}
      <section className="fh-hero-surface relative z-[25] border-b border-teal-950/20 text-white">
        <div aria-hidden="true" className="fh-hero-dots pointer-events-none absolute inset-0 opacity-45" />
        <div className="relative mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10">
          <div className="grid items-center gap-6 lg:grid-cols-[1.35fr_0.85fr] lg:gap-10">
            <div className="min-w-0">
              <p className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-emerald-100 backdrop-blur-xs">
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-amber-300 motion-safe:animate-pulse" />
                <span>
                  {(bundle?.stats?.total_resources ?? 3587).toLocaleString()} verified services · 100% of U.S. counties
                </span>
              </p>
              <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-5xl sm:leading-[1.08]">
                {strings.heroTitle}
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-teal-100/90 sm:text-base">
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
                    if (/^\d{5}$/.test(q.trim()) && (selectedStates.length > 0 || selectedCounties.length > 0 || selectedCities.length > 0)) {
                      setSelectedStates([]);
                      setSelectedCounties([]);
                      setSelectedCities([]);
                    }
                  }}
                  onSelectHit={handleSelectUniversalHit}
                  inputRef={searchInputRef}
                  darkSurface
                  onNearMeTap={handleToggleNearMe}
                  locatingUser={locatingUser}
                />
              </div>
            </div>

            {/* Desktop National Coverage & Instant Tools Glass Card */}
            <div className="no-print hidden rounded-2xl border border-white/15 bg-white/[0.08] p-5 backdrop-blur-md lg:block">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-widest text-amber-200">
                  Live Nationwide Coverage
                </span>
                <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200">
                  $0 Always Free
                </span>
              </div>

              <dl className="mt-3.5 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-white/10 bg-black/15 px-3.5 py-2.5">
                  <dt className="text-[11px] font-medium text-teal-100/75">Verified Services</dt>
                  <dd className="mt-0.5 font-[var(--font-display)] text-2xl font-extrabold tabular-nums text-white">
                    {(bundle?.stats?.total_resources ?? 3587).toLocaleString()}
                  </dd>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/15 px-3.5 py-2.5">
                  <dt className="text-[11px] font-medium text-teal-100/75">U.S. Counties</dt>
                  <dd className="mt-0.5 font-[var(--font-display)] text-2xl font-extrabold tabular-nums text-white">
                    100%
                  </dd>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/15 px-3.5 py-2.5">
                  <dt className="text-[11px] font-medium text-teal-100/75">HUD High-Need</dt>
                  <dd className="mt-0.5 font-[var(--font-display)] text-xl font-bold tabular-nums text-amber-200">
                    {(bundle?.stats?.hud_high_need_count ?? 2519).toLocaleString()}
                  </dd>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/15 px-3.5 py-2.5">
                  <dt className="text-[11px] font-medium text-teal-100/75">Languages</dt>
                  <dd className="mt-0.5 font-[var(--font-display)] text-xl font-bold text-white">
                    10 · RTL
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/12 pt-3.5">
                <Link
                  href={guideHref}
                  className="inline-flex min-h-9 flex-1 items-center justify-center rounded-xl bg-white px-3 text-xs font-semibold text-[#063b36] shadow-xs transition hover:bg-amber-50"
                >
                  {strings.printChecklist} &amp; QR
                </Link>
                <Link
                  href={`/guide?lang=${lang}&mode=tearoff`}
                  className="inline-flex min-h-9 flex-1 items-center justify-center rounded-xl border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20"
                >
                  Tear-Off Flyer
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 2: Expressive Tinted Situation Bento Launcher */}
      <section className="border-b border-slate-200/90 bg-white" aria-labelledby="starter-paths-heading">
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-7">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <h2
                id="starter-paths-heading"
                className="text-xs font-extrabold uppercase tracking-widest text-slate-500"
              >
                {strings.starterPathsTitle}
              </h2>
            </div>
            {activeStarterPath && (
              <button
                type="button"
                onClick={() => {
                  setActivePathSlug(null);
                  setSelectedCategory("all");
                }}
                className="text-xs font-semibold text-[#0b5d56] hover:underline"
              >
                {strings.clearFilters}
              </button>
            )}
          </div>

          <div className="no-scrollbar -mx-4 mt-3.5 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-1.5 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
            {starterPaths.map((path) => {
              const ptr = pathTranslations[path.id];
              const isSelected = activePathSlug === path.slug;
              const theme = CATEGORY_THEME[path.category] ?? CATEGORY_THEME.newcomer;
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
                  className={`group flex w-[78vw] max-w-xs shrink-0 snap-start flex-col justify-between rounded-2xl border ${theme.cardBorder} ${theme.cardTint} p-4.5 text-start transition duration-200 hover:-translate-y-1 hover:shadow-lg lg:w-auto lg:max-w-none ${
                    isSelected
                      ? `ring-2 ${theme.cardRing} ring-offset-2 shadow-md`
                      : "shadow-xs"
                  }`}
                >
                  <div>
                    <div className="flex w-full items-center justify-between gap-2">
                      <span
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${theme.solidBg} text-white shadow-sm transition group-hover:scale-105`}
                      >
                        <CategoryIcon category={path.category} className="h-5 w-5" />
                      </span>
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/80 text-xs font-bold shadow-2xs transition ${
                          isSelected
                            ? theme.badgeText
                            : "text-slate-500 group-hover:translate-x-0.5 group-hover:text-slate-900"
                        }`}
                      >
                        {isSelected ? "▾" : "→"}
                      </span>
                    </div>
                    <span className="mt-3.5 block font-[var(--font-display)] text-[15px] font-bold tracking-tight text-slate-950">
                      {ptr?.title ?? path.slug}
                    </span>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 line-clamp-2">
                      {ptr?.subtitle ?? ""}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {activeStarterPath?.tr?.steps_json && activeStarterPath.tr.steps_json.length > 0 && (
            <div className="mt-4 rounded-2xl border border-teal-200 bg-teal-50/50 p-4">
              <p className="font-[var(--font-display)] text-sm font-bold text-slate-950">
                {activeStarterPath.tr.title}
              </p>
              <ol className="mt-2.5 grid gap-3 text-xs leading-relaxed text-slate-700 sm:grid-cols-3">
                {activeStarterPath.tr.steps_json.map((step, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#063b36] text-xs font-bold text-white">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </section>

      {/* BAND 3: Editorial Date-Stamped "Pop-Ups Happening This Week" Feature Strip */}
      {spotlightEvents.length > 0 && viewMode === "list" && !searchQuery.trim() && (
        <section
          aria-labelledby="spotlight-popups-heading"
          className="no-print border-b border-amber-200/80 bg-gradient-to-r from-[#fef7e6] via-[#fdf4dc] to-[#fef8eb]"
        >
          <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2.5 w-2.5 rounded-full bg-amber-600 motion-safe:animate-pulse" aria-hidden="true" />
                <h2
                  id="spotlight-popups-heading"
                  className="text-xs font-extrabold uppercase tracking-widest text-amber-950"
                >
                  {strings.filterEvents} · {bundle?.stats?.active_events_count ?? spotlightEvents.length} nationwide
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setViewMode("calendar")}
                className="inline-flex items-center gap-1 rounded-full bg-amber-900/10 px-3 py-1 text-xs font-bold text-amber-950 transition hover:bg-amber-900/15"
              >
                <span>Open {strings.calendarView}</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>

            <div className="no-scrollbar -mx-4 mt-3 flex gap-3.5 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
              {spotlightEvents.map((ev) => {
                const tr = translations[ev.id];
                const dt = ev.event_starts_at ? new Date(ev.event_starts_at) : null;
                const monthLabel = dt && !Number.isNaN(dt.getTime())
                  ? dt.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }).toUpperCase()
                  : "NOW";
                const dayLabel = dt && !Number.isNaN(dt.getTime())
                  ? String(dt.getUTCDate())
                  : "•";
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => jumpToResourceCard(ev.id)}
                    className="group flex w-[82vw] max-w-sm shrink-0 items-center gap-3.5 rounded-2xl border border-amber-200/90 bg-white p-3.5 text-start shadow-xs transition hover:-translate-y-0.5 hover:border-amber-400 hover:shadow-md md:w-auto md:max-w-none"
                  >
                    <div
                      aria-hidden="true"
                      className="flex h-13 w-13 shrink-0 flex-col items-center justify-center rounded-xl bg-gradient-to-b from-amber-500 to-amber-600 text-white shadow-xs"
                    >
                      <span className="text-[10px] font-bold tracking-wider text-amber-100">
                        {monthLabel}
                      </span>
                      <span className="font-[var(--font-display)] text-lg font-extrabold leading-none">
                        {dayLabel}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                        {ev.city}, {ev.state}
                      </span>
                      <p className="mt-1 line-clamp-1 font-[var(--font-display)] text-sm font-bold text-slate-950 group-hover:text-[#0b5d56]">
                        {tr?.title ?? ev.org_name}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                        {ev.hours_summary}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* BAND 4: Elevated Directory Workspace */}
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
      {/* Anonymous Saved Help Plan Bar (appears ONLY when user saves >= 1 resource) */}
      {savedResources.length > 0 && (
        <section
          aria-label="My Help Plan"
          className="no-print mb-5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-teal-300 bg-teal-50 px-4 py-3 shadow-2xs"
        >
          <p className="text-xs font-medium text-teal-950">
            <strong className="font-semibold tabular-nums">{savedResources.length}</strong>{" "}
            {strings.savedPlanSuffix}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyHelpPlan}
              className="inline-flex min-h-8 items-center rounded-lg border border-teal-300 bg-white px-3 text-xs font-medium text-teal-950 hover:bg-teal-50"
            >
              {planCopied ? strings.copiedNotice : strings.copyForSms}
            </button>
            <Link
              href={`/guide?lang=${lang}&ids=${savedResources.map((r) => r.id).join(",")}`}
              className="inline-flex min-h-8 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white hover:bg-[#084742]"
            >
              {strings.printOnePagePlan}
            </Link>
            <button
              type="button"
              onClick={() => {
                setSavedIds([]);
                clearHelpPlanIds();
              }}
              className="inline-flex min-h-8 items-center px-2 text-xs text-slate-600 hover:text-slate-950 hover:underline"
            >
              {strings.clearLabel}
            </button>
          </div>
        </section>
      )}

      {/* Verified Directory + List | Map | Calendar + Cohesive Filter Dock */}
      <section aria-labelledby="directory-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h2
              id="directory-heading"
              className="text-xl font-bold tracking-tight text-slate-950"
            >
              {strings.directoryTitle}
            </h2>
            <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
              {totalMatchingCount.toLocaleString()}
              {queryingRemote ? " …" : ""}
            </span>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <Link
              href={guideHref}
              className="inline-flex min-h-9 items-center px-2 text-xs font-medium text-slate-600 hover:text-[#0b5d56] hover:underline sm:hidden"
            >
              {strings.printChecklist}
            </Link>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex min-h-9 items-center px-2 text-xs font-semibold text-[#0b5d56] hover:underline"
              >
                {strings.clearFilters}
              </button>
            )}

            <div
              role="group"
              aria-label="Directory view mode"
              className="inline-flex rounded-xl border border-slate-300 bg-white p-0.5 shadow-2xs"
            >
              {(["list", "map", "calendar"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={viewMode === mode}
                  onClick={() => setViewMode(mode)}
                  className={
                    viewMode === mode
                      ? "min-h-9 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white sm:min-h-8"
                      : "min-h-9 rounded-lg px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:min-h-8"
                  }
                >
                  {mode === "list"
                    ? strings.listView
                    : mode === "map"
                      ? strings.mapView
                      : strings.calendarView}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Cohesive Elevated Filter Dock */}
        <div className="no-print mt-4 space-y-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-sm sm:p-4">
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
                  ? "inline-flex min-h-10 shrink-0 items-center rounded-full bg-slate-950 px-4 text-xs font-semibold text-white shadow-xs sm:min-h-8"
                  : "inline-flex min-h-10 shrink-0 items-center rounded-full border border-slate-200 bg-slate-50 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:min-h-8"
              }
            >
              {strings.allCategories}
            </button>
            {CATEGORY_ORDER.map((cat) => {
              const active = selectedCategory === cat;
              const theme = CATEGORY_THEME[cat];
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
                      ? `inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full ${theme.activeChipBg} px-3.5 text-xs font-semibold text-white shadow-xs sm:min-h-8`
                      : "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 sm:min-h-8"
                  }
                >
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${active ? "bg-white" : theme.dot}`}
                  />
                  <span>{strings.categories[cat]}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <LocationFilterPopover
              resources={resources}
              locationFacets={lazyFacets ?? bundle?.location_facets}
              selectedStates={selectedStates}
              selectedCounties={selectedCounties}
              selectedCities={selectedCities}
              onChangeStates={handleUserStatesChange}
              onChangeCounties={handleUserCountiesChange}
              onChangeCities={handleUserCitiesChange}
              onClearLocations={handleClearLocations}
              onOpenRequest={ensureLocationFacets}
              label={strings.allCounties}
            />

            <button
              type="button"
              aria-pressed={areaSource === "gps"}
              disabled={locatingUser}
              onClick={handleToggleNearMe}
              className={
                areaSource === "gps"
                  ? "inline-flex min-h-10 items-center gap-1 rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white sm:min-h-8"
                  : "inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 sm:min-h-8"
              }
            >
              <span>
                {locatingUser
                  ? strings.nearMeLocating
                  : areaSource === "gps"
                    ? `${strings.nearMeActive} ×`
                    : strings.nearMeAction}
              </span>
            </button>

            <button
              type="button"
              aria-pressed={onlyOpenNow}
              onClick={() => setOnlyOpenNow((prev) => !prev)}
              className={
                onlyOpenNow
                  ? "inline-flex min-h-10 items-center rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white sm:min-h-8"
                  : "inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-8"
              }
            >
              {strings.filterOpenNow}
            </button>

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
              aria-pressed={onlyHudPriority}
              onClick={() => setOnlyHudPriority((prev) => !prev)}
              className={
                onlyHudPriority
                  ? "inline-flex min-h-10 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white sm:min-h-8"
                  : "inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-8"
              }
            >
              HUD High-Need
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

            <button
              type="button"
              onClick={handleSaveCountyOffline}
              title="Cache current local resources on this device for Airplane Mode or zero-signal emergencies"
              className={
                offlineSavedFlash
                  ? "inline-flex min-h-10 items-center rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white sm:min-h-8"
                  : "inline-flex min-h-10 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-8"
              }
            >
              {offlineSavedFlash
                ? `${strings.savedOfflineLabel} (${Math.min(filteredResources.length, 120)})`
                : offlinePack
                  ? `${strings.saveOfflineAction} · ${offlinePack.resources.length} cached`
                  : strings.saveOfflineAction}
            </button>
          </div>

          {geoMessage && (
            <p role="status" className="text-xs text-slate-600">
              {geoMessage}
            </p>
          )}

          {/* Transparent Location Relevance & Surrounding-Area Radius Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-1.5">
              {activeRemoteResult?.resolved_area ? (
                <span>
                  Showing help in &amp; around{" "}
                  <strong className="font-semibold text-slate-950">
                    {activeRemoteResult.resolved_area.label}
                  </strong>{" "}
                  <span className="font-medium text-[#0b5d56]">
                    (within {activeRemoteResult.resolved_area.radius_miles} mi · includes surrounding areas)
                  </span>
                  {activeRemoteResult.resolved_area.corrected_from && (
                    <span className="ms-1.5 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-950">
                      Matched from &ldquo;{activeRemoteResult.resolved_area.corrected_from}&rdquo;
                    </span>
                  )}
                </span>
              ) : activeRemoteResult?.fuzzy_category && deferredQuery.trim().length > 0 ? (
                <span>
                  Showing{" "}
                  <strong className="font-semibold text-slate-950">
                    {strings.categories[activeRemoteResult.fuzzy_category]}
                  </strong>{" "}
                  matches for{" "}
                  <span className="font-medium text-slate-800">
                    &ldquo;{deferredQuery.trim()}&rdquo;
                  </span>
                </span>
              ) : areaSource === "gps" ? (
                <span className="font-medium text-[#0b5d56]">
                  Sorted by your exact location (private — never stored)
                </span>
              ) : areaSource === "edge" && edgeHint ? (
                <span>
                  Showing help closest to{" "}
                  <strong className="font-semibold text-slate-900">
                    {edgeHint.city ? `${edgeHint.city}, ` : ""}
                    {edgeHint.state ?? "your area"}
                  </strong>{" "}
                  (approximate)
                </span>
              ) : areaSource === "saved" ? (
                <span>
                  Showing your remembered area on this device
                </span>
              ) : hasLocationFilter ? (
                <span>
                  Filtered to{" "}
                  <strong className="font-semibold text-slate-900">
                    {[...selectedCities, ...selectedCounties.map((c) => `${c} County`), ...selectedStates].join(", ")}
                  </strong>
                  {selectedCities.length === 1 && radiusMiles === 0 ? " (exact city only)" : ""}
                </span>
              ) : (
                <span>
                  Viewing all 50 states — type any city or ZIP above to include surrounding areas within {radiusMiles} mi
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {(Boolean(activeRemoteResult?.resolved_area) || selectedCities.length === 1 || (radiusMiles === 0 && deferredQuery.trim().length >= 3)) && (
                <div
                  role="group"
                  aria-label="Surrounding area radius"
                  className="inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-white p-0.5"
                >
                  {[
                    { value: 10, label: "10 mi" },
                    { value: 25, label: "25 mi" },
                    { value: 50, label: "50 mi" },
                    { value: 0, label: "Exact city" },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={radiusMiles === opt.value}
                      onClick={() => setRadiusMiles(opt.value)}
                      className={
                        radiusMiles === opt.value
                          ? "rounded-full bg-[#063b36] px-2.5 py-0.5 text-[11px] font-semibold text-white"
                          : "rounded-full px-2.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
              {areaSource !== "gps" && (
                <button
                  type="button"
                  disabled={locatingUser}
                  onClick={handleToggleNearMe}
                  className="font-medium text-[#0b5d56] hover:underline disabled:opacity-60"
                >
                  {locatingUser ? strings.nearMeLocating : "Use exact GPS"}
                </button>
              )}
              {(areaSource !== "none" || hasLocationFilter) && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="font-medium text-slate-600 hover:text-slate-950 hover:underline"
                >
                  All 50 states
                </button>
              )}
            </div>
          </div>

          {/* Active multi-select location chips (shown only when locations are selected) */}
          {hasLocationFilter && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {selectedStates.map((st) => (
                <button
                  key={`st-${st}`}
                  type="button"
                  onClick={() => setSelectedStates((prev) => prev.filter((x) => x !== st))}
                  className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-xs font-medium text-[#0b5d56] hover:bg-teal-100"
                >
                  <span>State: {st}</span>
                  <span aria-hidden="true">×</span>
                </button>
              ))}
              {selectedCounties.map((c) => (
                <button
                  key={`co-${c}`}
                  type="button"
                  onClick={() => setSelectedCounties((prev) => prev.filter((x) => x !== c))}
                  className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-xs font-medium text-[#0b5d56] hover:bg-teal-100"
                >
                  <span>{c} County</span>
                  <span aria-hidden="true">×</span>
                </button>
              ))}
              {selectedCities.map((city) => (
                <button
                  key={`ci-${city}`}
                  type="button"
                  onClick={() => setSelectedCities((prev) => prev.filter((x) => x !== city))}
                  className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-xs font-medium text-[#0b5d56] hover:bg-teal-100"
                >
                  <span>{city}</span>
                  <span aria-hidden="true">×</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Loading / Error / Calendar / Map / List */}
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
        ) : viewMode === "calendar" ? (
          <div className="mt-4">
            <CommunityCalendarView
              resources={filteredResources}
              translations={translations}
              lang={lang}
              selectedCounties={selectedCounties}
              selectedCities={selectedCities}
              onSelectResource={jumpToResourceCard}
            />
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
            <NationalResourceMap
              resources={filteredResources}
              mapPins={mapPins}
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
                const reportFeedback = reportResults[item.id];
                const isReporting = reportingId === item.id;
                const isSaved = savedIds.includes(item.id);
                const isHighlighted = highlightedResourceId === item.id;
                const isExpanded = Boolean(expandedCards[item.id]);
                const safeSrcUrl = safeExternalUrl(item.source_url);
                const telHref = safeTelHref(item.phone);
                const isConfidential = Boolean(item.is_confidential_location);
                const isOpenRightNow = Boolean(openStatusMap[item.id]?.isOpen);
                const catTheme = CATEGORY_THEME[item.category] ?? CATEGORY_THEME.newcomer;
                const quickFacts = [
                  item.no_id_required ? strings.noIdBadge : null,
                  item.walk_in ? strings.walkInBadge : null,
                  item.hud_need_tier === "high_priority" ? "HUD High-Need" : null,
                  item.irs_ein ? "IRS 501(c)(3)" : null,
                  item.is_faith_based ? "Open to all" : null,
                ].filter(Boolean) as string[];

                return (
                  <article
                    key={item.id}
                    id={`resource-card-${item.id}`}
                    tabIndex={-1}
                    className={`fh-card flex flex-col justify-between rounded-2xl border border-s-4 bg-white p-5 ${
                      item.is_event
                        ? "border-amber-300/90 border-s-amber-500"
                        : `border-slate-200/90 ${catTheme.sideAccent}`
                    } ${
                      isHighlighted ? "ring-2 ring-[#0b5d56] ring-offset-2" : ""
                    }`}
                  >
                    <div>
                      <header className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold ${catTheme.badgeBg} ${catTheme.badgeText}`}
                          >
                            <CategoryIcon category={item.category} className="h-3.5 w-3.5" />
                            <span>{strings.categories[item.category]}</span>
                          </span>
                          {item.is_event && (
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-950">
                              {strings.popUpBadge}
                            </span>
                          )}
                          {typeof item.distance_miles === "number" && (
                            <span className="rounded-full bg-teal-50 px-2 py-0.5 font-semibold tabular-nums text-[#0b5d56]">
                              {item.distance_miles.toFixed(1)} {strings.milesAway}
                            </span>
                          )}
                          {isOpenRightNow && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800">
                              <span
                                aria-hidden="true"
                                className="h-1.5 w-1.5 rounded-full bg-emerald-500 motion-safe:animate-pulse"
                              />
                              <span>{strings.openNowLabel}</span>
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          aria-pressed={isSaved}
                          onClick={() => toggleSavedResource(item.id)}
                          className={
                            isSaved
                              ? "no-print inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-teal-50 px-2.5 text-xs font-semibold text-[#0b5d56] ring-1 ring-teal-200 transition hover:bg-teal-100"
                              : "no-print inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition hover:border-teal-300 hover:bg-teal-50/50 hover:text-[#0b5d56]"
                          }
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            className="h-3.5 w-3.5"
                            fill={isSaved ? "currentColor" : "none"}
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                          </svg>
                          <span>{isSaved ? strings.savedAction : strings.saveAction}</span>
                        </button>
                      </header>

                      <h3 className="mt-3 text-lg font-bold leading-snug tracking-tight text-slate-950">
                        {tr?.title ?? item.org_name}
                      </h3>
                      {tr?.title && tr.title !== item.org_name && (
                        <p className="mt-0.5 text-xs font-medium text-slate-500">{item.org_name}</p>
                      )}

                      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                        {tr?.plain_summary ?? item.hours_summary}
                      </p>

                      {quickFacts.length > 0 && (
                        <p className="mt-2.5 text-xs font-medium text-slate-500">
                          {quickFacts.join(" · ")}
                        </p>
                      )}

                      {item.live_status && item.live_status !== "normal" && (
                        <p className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-1.5 text-xs font-medium text-amber-950">
                          {item.live_status === "limited_today"
                            ? "Limited capacity today"
                            : "High demand today"}
                          {item.live_status_note ? ` — ${item.live_status_note}` : " — call ahead before traveling."}
                        </p>
                      )}

                      {item.recently_reported && (
                        <p className="mt-2 text-xs font-medium text-amber-800">
                          {strings.recentlyReportedNotice}
                        </p>
                      )}

                      <dl className="mt-3.5 space-y-1.5 rounded-xl bg-slate-50/90 px-3.5 py-2.5 text-xs text-slate-700">
                        <div className="flex items-start gap-2">
                          <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="9" />
                            <path d="M12 7v5l3 2" strokeLinecap="round" />
                          </svg>
                          <div>
                            <dt className="sr-only">{strings.hoursLabel}</dt>
                            <dd>{item.hours_summary}</dd>
                          </div>
                        </div>
                        <div className="flex items-start gap-2 text-slate-600">
                          <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10Z" />
                            <circle cx="12" cy="11" r="2" />
                          </svg>
                          <div>
                            {isConfidential ? (
                              strings.confidentialNote
                            ) : (
                              <bdi dir="ltr">
                                {item.address} · <span className="font-medium text-slate-800">{item.city}, {item.state}</span>
                              </bdi>
                            )}
                          </div>
                        </div>
                      </dl>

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
                            className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-[#0b5d56] hover:underline"
                          >
                            <span>
                              {isExpanded ? strings.hideSteps : strings.showSteps}
                            </span>
                            <span aria-hidden="true">{isExpanded ? "▴" : "▾"}</span>
                          </button>

                          {isExpanded && (
                            <div
                              id={`steps-panel-${item.id}`}
                              className="mt-2 space-y-2 rounded-xl border border-teal-100 bg-teal-50/40 p-3 text-xs text-slate-700"
                            >
                              {tr?.what_to_bring && (
                                <p>
                                  <strong className="font-semibold text-slate-900">
                                    {strings.whatToBring}:{" "}
                                  </strong>
                                  {tr.what_to_bring}
                                </p>
                              )}
                              {tr?.how_to_start_steps &&
                                tr.how_to_start_steps.length > 0 && (
                                  <div>
                                    <p className="font-semibold text-slate-900">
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

                    <footer className="no-print mt-4 border-t border-slate-100 pt-3.5">
                      <div
                        className={`grid gap-2 ${
                          isConfidential ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-2"
                        }`}
                      >
                        {telHref ? (
                          <a
                            href={telHref}
                            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#063b36] px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0b5d56]"
                          >
                            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2">
                              <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.8a2 2 0 0 1-.4 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />
                            </svg>
                            <span>{strings.callAction}:</span>
                            <bdi dir="ltr">{item.phone}</bdi>
                          </a>
                        ) : (
                          <a
                            href={safeSrcUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#063b36] px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#0b5d56]"
                          >
                            <span>{strings.officialSource}</span>
                            <span aria-hidden="true">↗</span>
                          </a>
                        )}

                        {!isConfidential && (
                          <a
                            href={mapsDirectionUrl(item.address, item.org_name)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 transition hover:border-slate-400 hover:bg-slate-50"
                          >
                            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-3.5 w-3.5 text-slate-500" fill="none" stroke="currentColor" strokeWidth="2.1">
                              <polygon points="3 11 22 2 13 21 11 13 3 11" />
                            </svg>
                            <span>{strings.directionsAction}</span>
                          </a>
                        )}
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <div className="flex flex-wrap items-center gap-3">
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
                          <button
                            type="button"
                            aria-pressed={speakingId === item.id}
                            onClick={() => handleListenCard(item, tr)}
                            className={
                              speakingId === item.id
                                ? "inline-flex min-h-8 items-center font-semibold text-[#0b5d56] hover:underline"
                                : "inline-flex min-h-8 items-center text-slate-600 hover:text-[#0b5d56] hover:underline"
                            }
                          >
                            {speakingId === item.id
                              ? strings.stopListeningAction
                              : strings.listenAction}
                          </button>
                          {item.is_event && (
                            <>
                              <button
                                type="button"
                                onClick={() => downloadEventIcs(item, tr)}
                                className="inline-flex min-h-8 items-center text-slate-600 hover:text-[#0b5d56] hover:underline"
                              >
                                .ics
                              </button>
                              <Link
                                href={`/volunteer?event=${item.id}`}
                                className="inline-flex min-h-8 items-center text-slate-600 hover:text-[#0b5d56] hover:underline"
                              >
                                {strings.navVolunteer}
                              </Link>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="text-[11px] text-slate-400">
                            {strings.verifiedLabel}{" "}
                            {formatShortDate(item.last_verified_at, lang)}
                          </span>
                          <button
                            type="button"
                            disabled={Boolean(reportFeedback)}
                            aria-expanded={isReporting}
                            onClick={() =>
                              setReportingId(isReporting ? null : item.id)
                            }
                            className="min-h-8 text-[11px] text-slate-500 hover:text-red-700 hover:underline disabled:text-emerald-700 disabled:no-underline"
                          >
                            {reportFeedback ? strings.flaggedThanks : strings.flagOutdated}
                          </button>
                        </div>
                      </div>

                      {reportFeedback && (
                        <p role="status" className="mt-2 text-xs text-emerald-800">
                          {reportFeedback}
                        </p>
                      )}

                      {isReporting && !reportFeedback && (
                        <ReportContentInline
                          resourceId={item.id}
                          orgName={tr?.title ?? item.org_name}
                          lang={lang}
                          onSubmitted={(summary, autoPaused) =>
                            handleReportSubmitted(item.id, summary, autoPaused)
                          }
                          onCancel={() => setReportingId(null)}
                        />
                      )}
                    </footer>
                  </article>
                );
              })}
            </div>

            {visibleResources.length < totalMatchingCount && (
              <div className="no-print mt-6 text-center">
                <button
                  type="button"
                  disabled={queryingRemote}
                  onClick={() => {
                    if (!showAllCards) {
                      setShowAllCards(true);
                    } else {
                      setRemoteLimit((prev) => Math.min(prev + 48, 200));
                    }
                  }}
                  className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-900 shadow-2xs transition hover:bg-slate-50 disabled:opacity-60"
                >
                  {queryingRemote
                    ? "Loading more..."
                    : `${strings.showMorePrefix} (${totalMatchingCount.toLocaleString()})`}
                </button>
              </div>
            )}
          </>
        )}
      </section>
      </div>

      {/* Floating Bottom-Center Map / List Pill (Frosted Dark-Emerald Glass) */}
      <div className="no-print pointer-events-none fixed inset-x-0 bottom-[4.5rem] z-20 flex items-center justify-center px-4 md:bottom-6">
        <button
          type="button"
          onClick={() => {
            setViewMode(viewMode === "map" ? "list" : "map");
            document
              .getElementById("directory-heading")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
          className="fh-float-shadow pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-[#062e2b]/95 px-5 text-xs font-semibold text-white ring-1 ring-white/20 backdrop-blur-md transition hover:scale-[1.03] hover:bg-[#0b4b45] active:scale-[0.98]"
        >
          {viewMode === "map" ? (
            <>
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 text-amber-300" fill="none" stroke="currentColor" strokeWidth="2.1">
                <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" strokeLinecap="round" />
              </svg>
              <span>{strings.listView}</span>
            </>
          ) : (
            <>
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 text-amber-300" fill="none" stroke="currentColor" strokeWidth="2.1">
                <path d="M9 4 3 7v13l6-3 6 3 6-3V4l-6 3-6-3Z" strokeLinejoin="round" />
                <path d="M9 4v13M15 7v13" />
              </svg>
              <span>
                {strings.mapView} ({totalMatchingCount.toLocaleString()})
              </span>
            </>
          )}
        </button>
      </div>

      {/* Floating Bottom-End Controls: Saved Plan Pill + Scroll-Aware Back-to-Top */}
      <div className="no-print pointer-events-none fixed bottom-[4.5rem] end-3 z-20 flex items-center gap-2 sm:end-5 md:bottom-6 md:end-6">
        {savedResources.length > 0 && (
          <Link
            href={`/guide?lang=${lang}&ids=${savedResources.map((r) => r.id).join(",")}`}
            className="fh-float-shadow pointer-events-auto inline-flex min-h-11 items-center gap-1.5 rounded-full bg-amber-500 px-4 text-xs font-bold text-slate-950 ring-1 ring-amber-300 transition hover:scale-[1.03] hover:bg-amber-400"
          >
            <span>My Plan ({savedResources.length})</span>
          </Link>
        )}
        {showBackToTop && (
          <button
            type="button"
            aria-label="Back to top"
            onClick={() => {
              window.scrollTo({ top: 0, behavior: "smooth" });
              document.getElementById("main-content")?.focus();
            }}
            className="pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-300 bg-white/95 text-slate-800 shadow-lg backdrop-blur-xs transition hover:scale-105 hover:bg-white"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="m18 15-6-6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </div>
    </AppShell>
  );
}
