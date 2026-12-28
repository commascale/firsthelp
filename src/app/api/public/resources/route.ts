import { NextResponse } from "next/server";
import { createClientFromEnv } from "@aws-amplifygen3/backend-client-js";
import type { DirectoryQueryResult, ResourceTranslationRow } from "@/lib/backend";
import { APP_CONFIG, VALID_LANG_CODES } from "@/lib/config";

const VALID_LANGS = new Set<string>(VALID_LANG_CODES);
const VALID_CATS = new Set(["newcomer", "food", "addiction", "housing", "health", "legal"]);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * Public Open Data API for libraries, municipalities, 211 partners, and civic groups.
 * Supports:
 *  - ?format=json (default)
 *  - ?format=geojson (RFC 7946 FeatureCollection for GIS / maps)
 *  - ?format=hsds (Open Referral Human Services Data Specification v3 compatible)
 * Query filters: state, county, city, category, q, lang, hud=1, limit (1..200)
 */
export async function GET(request: Request) {
  if (!process.env["AMPLIFY_BACKEND_URL"] || !process.env["AMPLIFY_BACKEND_PUBLISHABLE_KEY"]) {
    return NextResponse.json(
      { error: "Directory backend unavailable." },
      { status: 503, headers: CORS_HEADERS }
    );
  }

  const { searchParams } = new URL(request.url);
  const langRaw = (searchParams.get("lang") ?? "en").toLowerCase();
  const lang = VALID_LANGS.has(langRaw) ? langRaw : "en";
  const format = (searchParams.get("format") ?? "json").toLowerCase();

  const stateParam = searchParams.get("state") ?? searchParams.get("states") ?? "";
  const states = stateParam
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z]{2}$/.test(s));

  const countyParam = searchParams.get("county") ?? searchParams.get("counties") ?? "";
  const counties = countyParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const cityParam = searchParams.get("city") ?? searchParams.get("cities") ?? "";
  const cities = cityParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const catRaw = (searchParams.get("category") ?? searchParams.get("cat") ?? "").toLowerCase();
  const category = VALID_CATS.has(catRaw) ? catRaw : null;
  const q = searchParams.get("q")?.trim() || null;
  const hud = searchParams.get("hud") === "1" || searchParams.get("hud") === "true";
  const limitRaw = Number(searchParams.get("limit") ?? 50);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(Math.floor(limitRaw), 200)) : 50;
  const offsetRaw = Number(searchParams.get("offset") ?? 0);
  const offset = Number.isFinite(offsetRaw) ? Math.max(0, Math.floor(offsetRaw)) : 0;

  try {
    const backend = createClientFromEnv();
    const { data, error } = await backend.rpc("query_directory_resources", {
      p_lang: lang,
      p_states: states.length > 0 ? states : null,
      p_counties: counties.length > 0 ? counties : null,
      p_cities: cities.length > 0 ? cities : null,
      p_category: category,
      p_query: q,
      p_no_id: false,
      p_walk_in: false,
      p_free: false,
      p_hud: hud,
      p_events: false,
      p_ids: null,
      p_limit: limit,
      p_offset: offset,
      p_lat: null,
      p_lng: null,
    });

    if (error || !data) {
      return NextResponse.json(
        { error: "Unable to query open directory." },
        { status: 500, headers: CORS_HEADERS }
      );
    }

    const result = data as DirectoryQueryResult;
    const trMap = new Map<number, ResourceTranslationRow>();
    for (const t of result.translations ?? []) {
      trMap.set(t.resource_id, t);
    }

    // Never expose confidential DV shelter coordinates or street addresses via public API
    const safeRows = (result.resources ?? []).map((r) => {
      const tr = trMap.get(r.id);
      const confidential = Boolean(r.is_confidential_location);
      return {
        id: r.id,
        slug: r.slug,
        name: tr?.title ?? r.org_name,
        legal_name: r.org_name,
        category: r.category,
        summary: tr?.plain_summary ?? r.hours_summary,
        hours: r.hours_summary,
        phone: r.phone,
        website_url: r.website_url,
        source_url: r.source_url,
        address: confidential ? "Confidential — call helpline for private intake" : r.address,
        city: r.city,
        county: r.county,
        state: r.state,
        lat: confidential ? null : r.lat,
        lng: confidential ? null : r.lng,
        is_free: r.is_free,
        no_id_required: r.no_id_required,
        walk_in: r.walk_in,
        is_faith_based: Boolean(r.is_faith_based),
        irs_ein: r.irs_ein ?? null,
        hud_need_tier: r.hud_need_tier ?? "standard",
        live_status: r.live_status ?? "normal",
        live_status_note: r.live_status_note ?? null,
        languages_spoken: r.languages_spoken,
        last_verified_at: r.last_verified_at,
      };
    });

    if (format === "geojson") {
      return NextResponse.json(
        {
          type: "FeatureCollection",
          metadata: {
            source: APP_CONFIG.name,
            license: "MIT / Open Civic Data",
            lang,
            total_matching: result.total_count,
            returned: safeRows.length,
          },
          features: safeRows
            .filter((r) => typeof r.lat === "number" && typeof r.lng === "number")
            .map((r) => ({
              type: "Feature",
              geometry: { type: "Point", coordinates: [r.lng, r.lat] },
              properties: {
                id: r.id,
                name: r.name,
                category: r.category,
                city: r.city,
                county: r.county,
                state: r.state,
                phone: r.phone,
                address: r.address,
                hours: r.hours,
                irs_ein: r.irs_ein,
                hud_need_tier: r.hud_need_tier,
                source_url: r.source_url,
              },
            })),
        },
        { headers: { ...CORS_HEADERS, "Content-Type": "application/geo+json; charset=utf-8" } }
      );
    }

    if (format === "hsds") {
      // Open Referral Human Services Data Specification (HSDS v3) compatible service objects
      return NextResponse.json(
        {
          schema: "https://docs.openreferral.org/en/latest/hsds/",
          provider: APP_CONFIG.name,
          total_items: result.total_count,
          size: safeRows.length,
          contents: safeRows.map((r) => ({
            id: `firsthelp-svc-${r.id}`,
            name: r.name,
            description: r.summary,
            url: r.website_url || r.source_url,
            status: r.live_status === "limited_today" ? "defunct_or_limited" : "active",
            fees_description: r.is_free ? "Free ($0)" : "Sliding scale",
            accreditations: r.irs_ein ? `IRS 501(c)(3) EIN ${r.irs_ein}` : undefined,
            organization: {
              id: `firsthelp-org-${r.id}`,
              name: r.legal_name,
              tax_id: r.irs_ein ?? undefined,
              url: r.source_url,
            },
            phones: r.phone ? [{ number: r.phone, type: "voice" }] : [],
            languages: r.languages_spoken.map((code) => ({ code })),
            service_at_locations: [
              {
                location: {
                  name: r.name,
                  latitude: r.lat,
                  longitude: r.lng,
                  addresses: [
                    {
                      address_1: r.address,
                      city: r.city,
                      state_province: r.state,
                      country: "US",
                    },
                  ],
                },
              },
            ],
            schedules: [{ description: r.hours }],
            last_assured_date: r.last_verified_at,
          })),
        },
        { headers: CORS_HEADERS }
      );
    }

    return NextResponse.json(
      {
        source: APP_CONFIG.name,
        license: "Open Civic Data (MIT)",
        lang,
        total_matching: result.total_count,
        limit,
        offset,
        formats_available: ["json", "geojson", "hsds"],
        resources: safeRows,
      },
      { headers: CORS_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: "Open data request failed." },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
