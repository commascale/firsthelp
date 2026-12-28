import { Suspense } from "react";
import { createClientFromEnv } from "@aws-amplifygen3/backend-client-js";
import type { LangCode } from "@/lib/config";
import type { DirectoryQueryResult } from "@/lib/backend";
import { CommunityHubClient } from "@/components/CommunityHubClient";
import { getCachedHubBundle } from "@/lib/hubServer";

const VALID_LANGS: readonly LangCode[] = ["en", "ar", "es", "bs", "bn"];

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

function HubShellSkeleton() {
  return (
    <div className="min-h-screen bg-[#f8f7f3]">
      <div className="h-10 border-b border-amber-200/80 bg-amber-50/70" />
      <div className="h-24 border-b border-slate-200 bg-white" />
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <div className="h-7 w-72 rounded bg-slate-200" />
        <div className="mt-2 h-4 w-96 max-w-full rounded bg-slate-200/70" />
        <div className="mt-4 h-12 w-full rounded-xl border border-slate-200 bg-white" />
        <div className="mt-8 grid gap-3.5 md:grid-cols-2">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="h-44 rounded-xl border border-slate-200 bg-white p-5"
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
  const params = await searchParams;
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

  const initialBundle = await getCachedHubBundle(lang);
  let initialQueryResult: DirectoryQueryResult | null = null;

  if (
    hasUrlFilter &&
    process.env["AMPLIFY_BACKEND_URL"] &&
    process.env["AMPLIFY_BACKEND_PUBLISHABLE_KEY"]
  ) {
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
        p_limit: 48,
        p_offset: 0,
        p_lat: null,
        p_lng: null,
        p_radius_miles: radius,
      });
      if (data && Array.isArray(data.resources)) {
        initialQueryResult = data as DirectoryQueryResult;
      }
    } catch {
      // Fallback to client hydration gracefully
    }
  }

  return (
    <CommunityHubClient
      initialBundle={initialBundle}
      initialQueryResult={initialQueryResult}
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
