import { Suspense } from "react";
import { createClientFromEnv } from "@aws-amplifygen3/backend-client-js";
import type { DirectoryQueryResult } from "@/lib/backend";
import { VALID_LANG_CODES, type LangCode } from "@/lib/config";
import { EmbedWidgetClient } from "@/components/EmbedWidgetClient";

const VALID_LANGS: readonly LangCode[] = VALID_LANG_CODES;

function parseCsv(val?: string): string[] {
  if (!val) return [];
  return Array.from(new Set(val.split(",").map((s) => s.trim()).filter(Boolean)));
}

async function EmbedLoader({
  searchParams,
}: {
  searchParams: Promise<{
    lang?: string;
    states?: string;
    state?: string;
    counties?: string;
    county?: string;
    cities?: string;
    city?: string;
    cat?: string;
    hud?: string;
  }>;
}) {
  const params = await searchParams;
  const rawLang = params?.lang as LangCode | undefined;
  const lang: LangCode = rawLang && VALID_LANGS.includes(rawLang) ? rawLang : "en";
  const states = parseCsv(params?.states || params?.state).map((s) => s.toUpperCase());
  const counties = parseCsv(params?.counties || params?.county);
  const cities = parseCsv(params?.cities || params?.city);
  const cat = params?.cat && params.cat !== "all" ? params.cat : null;
  const hud = params?.hud === "1";

  let result: DirectoryQueryResult = { total_count: 0, resources: [], translations: [] };

  if (process.env["AMPLIFY_BACKEND_URL"] && process.env["AMPLIFY_BACKEND_PUBLISHABLE_KEY"]) {
    try {
      const backend = createClientFromEnv();
      const { data } = await backend.rpc("query_directory_resources", {
        p_lang: lang,
        p_states: states.length > 0 ? states : null,
        p_counties: counties.length > 0 ? counties : null,
        p_cities: cities.length > 0 ? cities : null,
        p_category: cat,
        p_query: null,
        p_no_id: false,
        p_walk_in: false,
        p_free: false,
        p_hud: hud,
        p_events: false,
        p_ids: null,
        p_limit: 12,
        p_offset: 0,
        p_lat: null,
        p_lng: null,
      });
      if (data && Array.isArray(data.resources)) {
        result = data as DirectoryQueryResult;
      }
    } catch {
      // Graceful fallback
    }
  }

  const areaParts = [
    cities.length > 0 ? cities.join(", ") : "",
    counties.length > 0 ? `${counties.join(", ")} County` : "",
    states.length > 0 ? states.join(", ") : "",
  ].filter(Boolean);
  const areaTitle = areaParts.length > 0 ? areaParts.join(" · ") : "National Help Directory";

  const hubParams = new URLSearchParams();
  if (lang !== "en") hubParams.set("lang", lang);
  if (states.length > 0) hubParams.set("states", states.join(","));
  if (counties.length > 0) hubParams.set("counties", counties.join(","));
  if (cities.length > 0) hubParams.set("cities", cities.join(","));
  if (cat) hubParams.set("cat", cat);
  const fullHubUrl = `/${hubParams.toString() ? `?${hubParams.toString()}` : ""}`;

  return (
    <EmbedWidgetClient
      resources={result.resources}
      translations={result.translations}
      totalCount={result.total_count}
      lang={lang}
      areaTitle={areaTitle}
      fullHubUrl={fullHubUrl}
    />
  );
}

export default function EmbedPage({
  searchParams,
}: {
  searchParams: Promise<{
    lang?: string;
    states?: string;
    state?: string;
    counties?: string;
    county?: string;
    cities?: string;
    city?: string;
    cat?: string;
    hud?: string;
  }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-center text-sm text-slate-600">
          Loading verified local resources...
        </div>
      }
    >
      <EmbedLoader searchParams={searchParams} />
    </Suspense>
  );
}
