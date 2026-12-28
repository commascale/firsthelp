import { NextResponse } from "next/server";
import { US_STATE_CODES } from "@/lib/config";

const VALID_STATES = new Set<string>(US_STATE_CODES);

function safeDecode(val: string | null): string | null {
  if (!val) return null;
  try {
    const decoded = decodeURIComponent(val).trim();
    return decoded.length > 0 && decoded.length <= 80 ? decoded : null;
  } catch {
    const trimmed = val.trim();
    return trimmed.length > 0 && trimmed.length <= 80 ? trimmed : null;
  }
}

function parseCoord(val: string | null, min: number, max: number): number | null {
  if (!val) return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  // Round to 2 decimal places (~0.7 mi) to keep edge hints intentionally coarse & privacy-preserving
  return Math.round(n * 100) / 100;
}

/**
 * Privacy-preserving, $0/mo coarse location hint from AWS CloudFront edge headers.
 * Never logs IP addresses, never calls third-party GeoIP APIs, never stores user data.
 */
export async function GET(request: Request) {
  const h = request.headers;
  const country = (
    h.get("cloudfront-viewer-country") ??
    h.get("x-vercel-ip-country") ??
    ""
  )
    .trim()
    .toUpperCase();

  // Only auto-hint for US visitors (or when country header isn't present)
  if (country && country !== "US") {
    return NextResponse.json(
      { detected: false, source: "none", state: null, city: null, lat: null, lng: null },
      { headers: { "Cache-Control": "no-store, private" } }
    );
  }

  const rawState = (
    h.get("cloudfront-viewer-country-region") ??
    h.get("x-vercel-ip-country-region") ??
    ""
  )
    .trim()
    .toUpperCase();
  const state = VALID_STATES.has(rawState) ? rawState : null;

  const city = safeDecode(
    h.get("cloudfront-viewer-city") ?? h.get("x-vercel-ip-city")
  );
  const lat = parseCoord(
    h.get("cloudfront-viewer-latitude") ?? h.get("x-vercel-ip-latitude"),
    18,
    72
  );
  const lng = parseCoord(
    h.get("cloudfront-viewer-longitude") ?? h.get("x-vercel-ip-longitude"),
    -180,
    -65
  );

  const detected = Boolean(state || (lat !== null && lng !== null));

  return NextResponse.json(
    {
      detected,
      source: detected ? "edge_header" : "none",
      state,
      city,
      lat,
      lng,
    },
    { headers: { "Cache-Control": "no-store, private" } }
  );
}
