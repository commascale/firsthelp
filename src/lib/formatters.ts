import type { LangCode } from "./config";
import type { SocialFeedSourceRow, SourceChannel } from "./backend";

export function formatShortDate(iso: string, lang: LangCode = "en"): string {
  try {
    return new Intl.DateTimeFormat(lang, {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

/** @deprecated Use formatShortDate */
export const formatDetroitDate = formatShortDate;

export function formatPlatformLabel(platform: SocialFeedSourceRow["platform"]): string {
  switch (platform) {
    case "bluesky":
      return "Bluesky";
    case "rss":
      return "Official RSS";
    case "ical":
      return "Public Calendar";
    case "meta_graph":
      return "Partner Social Pages";
    case "newsletter":
      return "Email Newsletter";
    case "community_social":
      return "Community Flyers";
    default:
      return platform;
  }
}

export function formatSourceChannel(channel?: SourceChannel): string {
  switch (channel) {
    case "instagram_caption":
      return "Instagram";
    case "facebook_post":
      return "Facebook";
    case "whatsapp_flyer":
      return "WhatsApp";
    case "bluesky_feed":
      return "Bluesky";
    case "rss_ical_feed":
      return "Civic feed";
    case "meta_partner_api":
      return "Partner page";
    case "newsletter_email":
      return "Newsletter";
    case "manual_form":
      return "Direct update";
    default:
      return "Community post";
  }
}

export function formatSyncStatus(status: string): string {
  switch (status) {
    case "ready":
      return "Ready";
    case "active":
      return "Active";
    case "awaiting_partner_token":
      return "Partner setup pending";
    default:
      return status.replace(/_/g, " ");
  }
}

export function formatModerationStatus(
  status: "pending" | "approved" | "rejected"
): string {
  switch (status) {
    case "approved":
      return "Published";
    case "rejected":
      return "Not approved";
    case "pending":
    default:
      return "Pending review";
  }
}

export function formatReportReason(reason: string): string {
  switch (reason) {
    case "wrong_hours_or_closed":
      return "Wrong hours or closed";
    case "wrong_phone_or_link":
      return "Wrong phone or broken link";
    case "confidential_address_exposed":
      return "Confidential address exposed";
    case "scam_or_charging_money":
      return "Scam or charging money";
    case "harmful_or_inappropriate":
      return "Harmful or inappropriate content";
    default:
      return reason.replace(/_/g, " ");
  }
}

export function formatEngineVerdict(verdict: string): string {
  switch (verdict) {
    case "auto_paused":
      return "Auto-paused by engine";
    case "escalate_priority":
      return "Priority review";
    case "watch_verify":
      return "Watch & verify";
    case "duplicate_ignored":
      return "Duplicate ignored";
    default:
      return verdict.replace(/_/g, " ");
  }
}

/**
 * Strips internal env var / implementation hints from public feed descriptions
 * without mutating database records.
 */
export function cleanPublicFeedDescription(description: string): string {
  return description
    .replace(/\s*\(set\s+[A-Z0-9_]+\s+secret\)/gi, "")
    .replace(/\s*\(no scraping,\s*zero API key\)/gi, "")
    .replace(/\s*->\s*/g, " to ")
    .trim();
}
