import { APP_CONFIG } from "./config";
import type { ResourceRow, ResourceTranslationRow } from "./backend";
import { safeExternalUrl } from "./urlSafety";

function escapeIcsText(input: string): string {
  return input
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function toIcsUtc(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function buildEventBlock(
  item: ResourceRow,
  tr?: ResourceTranslationRow
): string {
  const now = new Date();
  const rawStart = item.event_starts_at ? new Date(item.event_starts_at) : now;
  const start = Number.isNaN(rawStart.getTime()) ? now : rawStart;
  // Default single calendar appointment duration to 2 hours when event_ends_at spans multi-week recurring window
  const rawEnd = item.event_ends_at ? new Date(item.event_ends_at) : new Date(start.getTime() + 2 * 3600 * 1000);
  const diffHours = (rawEnd.getTime() - start.getTime()) / (3600 * 1000);
  const end =
    Number.isNaN(rawEnd.getTime()) || diffHours <= 0 || diffHours > 12
      ? new Date(start.getTime() + 2 * 3600 * 1000)
      : rawEnd;

  const title = tr?.title ?? item.org_name;
  const descParts = [
    tr?.plain_summary ?? "",
    `Hours: ${item.hours_summary}`,
    item.phone ? `Phone: ${item.phone}` : "",
    item.no_id_required ? "No ID required." : "",
    `Source: ${safeExternalUrl(item.source_url)}`,
  ].filter(Boolean);

  const location = item.is_confidential_location
    ? `${item.city}, ${item.state} (Call for private details)`
    : item.address;

  const lines = [
    "BEGIN:VEVENT",
    `UID:firsthelp-event-${item.id}@firsthelp.local`,
    `DTSTAMP:${toIcsUtc(now)}`,
    `DTSTART:${toIcsUtc(start)}`,
    `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`,
    `URL:${safeExternalUrl(item.source_url)}`,
    "END:VEVENT",
  ];
  return lines.join("\r\n");
}

export function generateIcsCalendar(
  events: ResourceRow[],
  translations: Record<number, ResourceTranslationRow> = {},
  calendarName = `${APP_CONFIG.name} — Metro Detroit Community Events`
): string {
  const header = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${APP_CONFIG.name}//Community Help Hub//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
    "X-WR-TIMEZONE:America/Detroit",
  ].join("\r\n");

  const body = events.map((ev) => buildEventBlock(ev, translations[ev.id])).join("\r\n");
  return `${header}\r\n${body ? `${body}\r\n` : ""}END:VCALENDAR\r\n`;
}

export function downloadEventIcs(
  event: ResourceRow,
  tr?: ResourceTranslationRow
): void {
  const ics = generateIcsCalendar([event], tr ? { [event.id]: tr } : {});
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${event.slug || `event-${event.id}`}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
