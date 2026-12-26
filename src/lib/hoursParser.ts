import type { ResourceRow } from "./backend";

export interface OpenNowStatus {
  isOpen: boolean;
  label: string;
}

const DAY_INDEX: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

function getDetroitNowParts(now: Date): { day: number; minutes: number } {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Detroit",
      weekday: "short",
      hour: "numeric",
      minute: "numeric",
      hour12: false,
    }).formatToParts(now);

    const wd = (parts.find((p) => p.type === "weekday")?.value ?? "Mon")
      .slice(0, 3)
      .toLowerCase();
    const hourRaw = Number(parts.find((p) => p.type === "hour")?.value ?? 12);
    const hour = hourRaw === 24 ? 0 : hourRaw;
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return { day: DAY_INDEX[wd] ?? 1, minutes: hour * 60 + minute };
  } catch {
    return { day: now.getDay(), minutes: now.getHours() * 60 + now.getMinutes() };
  }
}

function parseClockMinutes(hourStr: string, minStr: string | undefined, mer: string): number {
  let h = Number(hourStr);
  const m = minStr ? Number(minStr) : 0;
  const upper = mer.toUpperCase();
  if (upper === "PM" && h < 12) h += 12;
  if (upper === "AM" && h === 12) h = 0;
  return h * 60 + m;
}

function expandDays(text: string): Set<number> {
  const lower = text.toLowerCase();
  const days = new Set<number>();

  if (/\bdaily\b|\bevery\s*day\b|\b7\s*days\b|\b24\/7\b/.test(lower)) {
    for (let i = 0; i < 7; i += 1) days.add(i);
    return days;
  }

  // Day ranges like Mon-Fri or Tue–Thu
  const rangeRegex =
    /\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\s*[-–—to]+\s*(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/g;
  let match: RegExpExecArray | null;
  while ((match = rangeRegex.exec(lower)) !== null) {
    const start = DAY_INDEX[match[1]];
    const end = DAY_INDEX[match[2]];
    if (start !== undefined && end !== undefined) {
      let cur = start;
      for (let guard = 0; guard < 7; guard += 1) {
        days.add(cur);
        if (cur === end) break;
        cur = (cur + 1) % 7;
      }
    }
  }

  // Standalone day mentions like Sat, Tue & Thu
  const singleRegex = /\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/g;
  while ((match = singleRegex.exec(lower)) !== null) {
    const idx = DAY_INDEX[match[1]];
    if (idx !== undefined) days.add(idx);
  }

  return days;
}

/**
 * Evaluates whether a resource is open right now in America/Detroit local time.
 * Conservative on ambiguous schedules (returns isOpen: false unless clearly open).
 */
export function evaluateOpenNow(
  resource: Pick<ResourceRow, "hours_summary" | "is_event" | "event_starts_at" | "event_ends_at">,
  now: Date = new Date()
): OpenNowStatus {
  const text = resource.hours_summary || "";
  if (/\b24\/7\b|\b24\s*hours\b/i.test(text)) {
    return { isOpen: true, label: "Open 24/7" };
  }

  const { day, minutes } = getDetroitNowParts(now);

  // Check explicit time range like 8:30 AM – 5:00 PM or 10 AM - 2 PM
  const timeRange = text.match(
    /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*[-–—to]+\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i
  );

  if (timeRange) {
    const startMin = parseClockMinutes(timeRange[1], timeRange[2], timeRange[3]);
    const endMin = parseClockMinutes(timeRange[4], timeRange[5], timeRange[6]);
    const openDays = expandDays(text);
    const matchesDay = openDays.size === 0 ? true : openDays.has(day);

    const withinTime =
      endMin >= startMin
        ? minutes >= startMin && minutes <= endMin
        : minutes >= startMin || minutes <= endMin;

    if (matchesDay && withinTime) {
      return { isOpen: true, label: "Open now" };
    }
    return { isOpen: false, label: "Closed now" };
  }

  // Fall back to explicit event window if no daily schedule pattern exists
  if (resource.is_event && resource.event_starts_at && resource.event_ends_at) {
    const startMs = new Date(resource.event_starts_at).getTime();
    const endMs = new Date(resource.event_ends_at).getTime();
    const nowMs = now.getTime();
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && nowMs >= startMs && nowMs <= endMs) {
      return { isOpen: true, label: "Happening now" };
    }
  }

  return { isOpen: false, label: "Check hours" };
}
