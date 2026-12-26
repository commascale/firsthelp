"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { LangCode } from "@/lib/config";
import type { ResourceRow, ResourceTranslationRow } from "@/lib/backend";
import { downloadEventIcs } from "@/lib/ics";
import { mapsDirectionUrl, safeTelHref } from "@/lib/urlSafety";

interface CommunityCalendarViewProps {
  resources: ResourceRow[];
  translations: Record<number, ResourceTranslationRow>;
  lang: LangCode;
  selectedCounties: string[];
  selectedCities: string[];
  onSelectResource: (resourceId: number) => void;
}

function getDetroitDateKey(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Detroit",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function formatDayHeading(iso: string, lang: LangCode): string {
  try {
    return new Intl.DateTimeFormat(lang, {
      timeZone: "America/Detroit",
      weekday: "long",
      month: "short",
      day: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function CommunityCalendarView({
  resources,
  translations,
  lang,
  selectedCounties,
  selectedCities,
  onSelectResource,
}: CommunityCalendarViewProps) {
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const events = useMemo(() => {
    return resources
      .filter((r) => r.is_event)
      .sort((a, b) => {
        const aTime = a.event_starts_at ? new Date(a.event_starts_at).getTime() : 0;
        const bTime = b.event_starts_at ? new Date(b.event_starts_at).getTime() : 0;
        return aTime - bTime;
      });
  }, [resources]);

  const groupedByDay = useMemo(() => {
    const map = new Map<string, { label: string; items: ResourceRow[] }>();
    for (const ev of events) {
      const iso = ev.event_starts_at ?? ev.last_verified_at;
      const key = getDetroitDateKey(iso);
      const existing = map.get(key);
      if (existing) {
        existing.items.push(ev);
      } else {
        map.set(key, { label: formatDayHeading(iso, lang), items: [ev] });
      }
    }
    return Array.from(map.entries()).map(([key, val]) => ({ key, ...val }));
  }, [events, lang]);

  // Build next 14 days mini-strip so residents can jump straight to days with drives
  const nextDays = useMemo(() => {
    const today = new Date();
    const daysWithCounts = new Map(groupedByDay.map((g) => [g.key, g.items.length]));
    return Array.from({ length: 14 }, (_, idx) => {
      const d = new Date(today.getTime() + idx * 86400000);
      const key = getDetroitDateKey(d.toISOString());
      const weekday = new Intl.DateTimeFormat(lang, {
        timeZone: "America/Detroit",
        weekday: "short",
      }).format(d);
      const dayNum = new Intl.DateTimeFormat(lang, {
        timeZone: "America/Detroit",
        day: "numeric",
      }).format(d);
      return {
        key,
        weekday,
        dayNum,
        count: daysWithCounts.get(key) ?? 0,
      };
    });
  }, [groupedByDay, lang]);

  const visibleGroups = useMemo(() => {
    if (!selectedDay) return groupedByDay;
    return groupedByDay.filter((g) => g.key === selectedDay);
  }, [groupedByDay, selectedDay]);

  const subscribeFeedUrl = useMemo(() => {
    const params = new URLSearchParams();
    if (lang !== "en") params.set("lang", lang);
    if (selectedCounties.length > 0) params.set("counties", selectedCounties.join(","));
    if (selectedCities.length > 0) params.set("cities", selectedCities.join(","));
    const qs = params.toString();
    return qs ? `/api/calendar.ics?${qs}` : "/api/calendar.ics";
  }, [lang, selectedCounties, selectedCities]);

  return (
    <div className="space-y-4">
      {/* Calendar toolbar + 14-day quick selector */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-950">
              Upcoming community drives &amp; clinics ({events.length})
            </h3>
            <p className="text-xs text-slate-500">
              Auto-expiring pop-up schedules in Detroit local time.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={subscribeFeedUrl}
              download="firsthelp-community-calendar.ics"
              className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              Download calendar (.ics)
            </a>
            <Link
              href="/submit"
              className="inline-flex min-h-9 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white hover:bg-[#084742]"
            >
              Add an event
            </Link>
          </div>
        </div>

        <div className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            aria-pressed={selectedDay === null}
            onClick={() => setSelectedDay(null)}
            className={
              selectedDay === null
                ? "flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-slate-900 px-2.5 text-xs font-medium text-white"
                : "flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            }
          >
            <span>All</span>
            <span className="tabular-nums text-[11px] opacity-80">{events.length}</span>
          </button>

          {nextDays.map((day) => {
            const active = selectedDay === day.key;
            const hasEvents = day.count > 0;
            return (
              <button
                key={day.key}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedDay(active ? null : day.key)}
                className={
                  active
                    ? "flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-[#0b5d56] px-2 text-xs font-medium text-white"
                    : hasEvents
                      ? "flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center rounded-lg border border-teal-200 bg-teal-50/50 px-2 text-xs font-medium text-slate-900 hover:bg-teal-50"
                      : "flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-400 hover:bg-slate-50"
                }
              >
                <span className="text-[11px]">{day.weekday}</span>
                <span className="text-sm font-semibold tabular-nums">{day.dayNum}</span>
                {hasEvents && (
                  <span
                    className={`text-[10px] tabular-nums ${
                      active ? "text-teal-100" : "text-[#0b5d56]"
                    }`}
                  >
                    {day.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Agenda list */}
      {visibleGroups.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">
            No scheduled pop-up events match the selected date and filters.
          </p>
          {selectedDay && (
            <button
              type="button"
              onClick={() => setSelectedDay(null)}
              className="mt-3 inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              Show all upcoming dates
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {visibleGroups.map((group) => (
            <div key={group.key}>
              <h4 className="text-xs font-semibold text-slate-600">{group.label}</h4>
              <ul
                role="list"
                className="mt-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                {group.items.map((ev) => {
                  const tr = translations[ev.id];
                  const telHref = safeTelHref(ev.phone);
                  return (
                    <li key={ev.id} className="p-4 sm:px-5">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span>
                              {ev.city}, {ev.county} County
                            </span>
                            {ev.no_id_required && (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                                No ID Needed
                              </span>
                            )}
                            {ev.walk_in && (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700">
                                Walk-In
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onSelectResource(ev.id)}
                            className="mt-1 text-start text-base font-semibold text-slate-950 hover:text-[#0b5d56] hover:underline"
                          >
                            {tr?.title ?? ev.org_name}
                          </button>
                          <p className="mt-1 text-xs text-slate-700">{ev.hours_summary}</p>
                          {!ev.is_confidential_location && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              <bdi dir="ltr">{ev.address}</bdi>
                            </p>
                          )}
                        </div>

                        <div className="flex shrink-0 flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => downloadEventIcs(ev, tr)}
                            className="inline-flex min-h-9 items-center rounded-lg border border-[#0b5d56]/30 bg-teal-50/80 px-3 text-xs font-semibold text-[#0b5d56] hover:bg-teal-100"
                          >
                            Add to Calendar
                          </button>
                          <Link
                            href={`/volunteer?event=${ev.id}`}
                            className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
                          >
                            Volunteer
                          </Link>
                          {telHref && (
                            <a
                              href={telHref}
                              className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Call
                            </a>
                          )}
                          {!ev.is_confidential_location && (
                            <a
                              href={mapsDirectionUrl(ev.address, ev.org_name)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Directions
                            </a>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
