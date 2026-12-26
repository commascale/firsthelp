import { NextResponse } from "next/server";
import { getCachedHubBundle } from "@/lib/hubServer";
import { generateIcsCalendar } from "@/lib/ics";
import type { ResourceTranslationRow } from "@/lib/backend";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const countiesParam = (url.searchParams.get("counties") ?? url.searchParams.get("county") ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const citiesParam = (url.searchParams.get("cities") ?? url.searchParams.get("city") ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const langParam = (url.searchParams.get("lang") ?? "en").trim().toLowerCase();

  const bundle = await getCachedHubBundle();
  const allEvents = (bundle?.resources ?? []).filter((r) => r.is_event);

  const filtered = allEvents.filter((ev) => {
    if (countiesParam.length > 0 && !countiesParam.includes(ev.county.toLowerCase())) {
      return false;
    }
    if (citiesParam.length > 0 && !citiesParam.includes(ev.city.toLowerCase())) {
      return false;
    }
    return true;
  });

  const trMap: Record<number, ResourceTranslationRow> = {};
  for (const row of bundle?.translations ?? []) {
    if (row.lang === langParam || (!trMap[row.resource_id] && row.lang === "en")) {
      trMap[row.resource_id] = row;
    }
  }

  const labelSuffix =
    citiesParam.length > 0
      ? citiesParam.join(", ")
      : countiesParam.length > 0
        ? countiesParam.join(", ")
        : "Metro Detroit";

  const ics = generateIcsCalendar(
    filtered,
    trMap,
    `FirstHelp Community Calendar (${labelSuffix})`
  );

  return new NextResponse(ics, {
    status: 200,
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'inline; filename="firsthelp-community-calendar.ics"',
      "cache-control": "public, max-age=300",
    },
  });
}
