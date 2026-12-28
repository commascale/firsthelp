import { Suspense } from "react";
import { headers } from "next/headers";
import { createClientFromEnv } from "@aws-amplifygen3/backend-client-js";
import { VALID_LANG_CODES, type LangCode } from "@/lib/config";
import type { DirectoryQueryResult } from "@/lib/backend";
import { CommunityHubClient } from "@/components/CommunityHubClient";
import { getCachedHubBundle } from "@/lib/hubServer";

const VALID_LANGS: readonly LangCode[] = VALID_LANG_CODES;

function parseCsv(val?: string): string[] {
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

function safeDecodeCity(raw: string | null): string | null {
  if (!raw) return null;
  try {
    return decodeURIComponent(raw).trim() || null;
  } catch {
    return raw.trim() || null;
  }
}

function HubShellSkeleton() {
  return (
    <div className="min-h-screen bg-[#f4f6f5]">
      <div className="h-10 border-b border-amber-200/80 bg-amber-50/70" />
      <div className="h-15 border-b border-slate-200 bg-white" />
      <div className="fh-hero-surface h-64 w-full" />
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="h-44 rounded-2xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

interface HomeSearchParams {
  lang?: string;
  states?: string;
  counties?: string;
  cities?: string;
  radius?: string;
  cat?: string;
  q?: string;
  noId?: string;
  walkIn?: string;
  free?: string;
  hud?: string;
  events?: string;
}

async function HubWithInitialData({
  searchParams,
}: {
  searchParams: Promise<HomeSearchParams>;
}) {
  const [params, h] = await Promise.all([searchParams, headers()]);
  const rawLang = params?.lang as LangCode | undefined;
  const lang: LangCode = rawLang && VALID_LANGS.includes(rawLang) ? rawLang : "en";

  const states = parseCsv(params?.states).map((s) => s.toUpperCase());
  const counties = parseCsv(params?.counties);
  const cities = parseCsv(params?.cities);
  const rawRadius =
    params?.radius !== undefined && params.radius !== "" ? Number(params.radius) : NaN;
  const radius = [0, 10, 25, 50].includes(rawRadius) ? rawRadius : 25;
  const cat = params?.cat && params.cat !== "all" ? params.cat : null;
  const q = params?.q?.trim() || null;
  const noId = params?.noId === "1";
  const walkIn = params?.walkIn === "1";
  const free = params?.free === "1";
  const hud = params?.hud === "1";
  const events = params?.events === "1";

  const hasUrlFilter =
    states.length > 0 ||
    counties.length > 0 ||
    cities.length > 0 ||
    Boolean(cat) ||
    Boolean(q) ||
    noId ||
    walkIn ||
    free ||
    hud ||
    events;

  // Read AWS Amplify CloudFront viewer geo headers directly on SSR (0ms, eliminates /api/geo + CORS waterfall!)
  const country = (h.get("cloudfront-viewer-country") ?? "").trim().toUpperCase();
  const region = (h.get("cloudfront-viewer-country-region") ?? "").trim().toUpperCase();
  const city = safeDecodeCity(h.get("cloudfront-viewer-city"));
  const latRaw = Number(h.get("cloudfront-viewer-latitude"));
  const lngRaw = Number(h.get("cloudfront-viewer-longitude"));
  const hasValidEdgeCoords =
    country === "US" &&
    Number.isFinite(latRaw) &&
    Number.isFinite(lngRaw) &&
    (latRaw !== 0 || lngRaw !== 0);

  const initialEdgeHint =
    !hasUrlFilter && country === "US" && (hasValidEdgeCoords || /^[A-Z]{2}$/.test(region))
      ? {
          city,
          state: /^[A-Z]{2}$/.test(region) ? region : null,
          lat: hasValidEdgeCoords ? Math.round(latRaw * 20) / 20 : null,
          lng: hasValidEdgeCoords ? Math.round(lngRaw * 20) / 20 : null,
        }
      : null;

  const canQueryBackend = Boolean(
    process.env["AMPLIFY_BACKEND_URL"] && process.env["AMPLIFY_BACKEND_PUBLISHABLE_KEY"]
  );

  const shouldPreloadQuery =
    canQueryBackend && (hasUrlFilter || Boolean(initialEdgeHint?.lat && initialEdgeHint?.lng));

  const [initialBundle, initialQueryResult] = await Promise.all([
    getCachedHubBundle(lang),
    shouldPreloadQuery
      ? (async (): Promise<DirectoryQueryResult | null> => {
          try {
            const backend = createClientFromEnv();
            const { data } = await backend.rpc("query_directory_resources", {
              p_lang: lang,
              p_states: states.length > 0 ? states : null,
              p_counties: counties.length > 0 ? counties : null,
              p_cities: cities.length > 0 ? cities : null,
              p_category: cat,
              p_query: q,
              p_no_id: noId,
              p_walk_in: walkIn,
              p_free: free,
              p_hud: hud,
              p_events: events,
              p_ids: null,
              p_limit: hasUrlFilter ? 48 : 24,
              p_offset: 0,
              p_lat: !hasUrlFilter ? (initialEdgeHint?.lat ?? null) : null,
              p_lng: !hasUrlFilter ? (initialEdgeHint?.lng ?? null) : null,
              p_radius_miles: radius,
            });
            if (data && Array.isArray(data.resources)) {
              return data as DirectoryQueryResult;
            }
          } catch {
            // Fallback to bundle gracefully
          }
          return null;
        })()
      : Promise.resolve(null),
  ]);

  return (
    <CommunityHubClient
      initialBundle={initialBundle}
      initialQueryResult={initialQueryResult}
      initialEdgeHint={initialEdgeHint}
    />
  );
}

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<HomeSearchParams>;
}) {
  return (
    <Suspense fallback={<HubShellSkeleton />}>
      <HubWithInitialData searchParams={searchParams} />
    </Suspense>
  );
}
