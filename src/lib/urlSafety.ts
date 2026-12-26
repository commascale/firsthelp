/**
 * Strict URL protocol sanitization to block javascript:, data:, vbscript:, embedded credentials, etc.
 */
export function safeExternalUrl(
  rawUrl: string | null | undefined,
  fallback = "https://www.mi211.org/"
): string {
  if (!rawUrl) return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed || /\s/.test(trimmed)) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      !parsed.username &&
      !parsed.password
    ) {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function isValidHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true; // optional field
  if (/\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

export function safeTelHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^\d+]/g, "");
  return cleaned.length >= 3 ? `tel:${cleaned}` : null;
}

export function mapsDirectionUrl(address: string, orgName: string): string {
  const q = encodeURIComponent(`${orgName}, ${address}`);
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}
