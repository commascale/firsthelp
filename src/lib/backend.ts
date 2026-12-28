import { createClient } from "@aws-amplifygen3/backend-client-js";
import type { CategoryCode, LangCode } from "./config";

export interface ResourceRow {
  id: number;
  slug: string;
  org_name: string;
  category: CategoryCode;
  address: string;
  city: string;
  county: string;
  state: string;
  lat: number | null;
  lng: number | null;
  distance_miles?: number | null;
  is_confidential_location?: boolean;
  recently_reported?: boolean;
  irs_ein?: string | null;
  irs_ntee_code?: string | null;
  is_faith_based?: boolean;
  hud_need_tier?: "high_priority" | "elevated" | "standard";
  hud_need_note?: string | null;
  live_status?: "normal" | "high_demand" | "limited_today";
  live_status_note?: string | null;
  phone: string | null;
  website_url: string | null;
  source_url: string;
  source_type: "municipal" | "county" | "nonprofit_site" | "social_flyer";
  hours_summary: string;
  is_free: boolean;
  no_id_required: boolean;
  walk_in: boolean;
  languages_spoken: string[];
  is_event?: boolean;
  event_starts_at?: string | null;
  event_ends_at?: string | null;
  status: "pending" | "verified" | "paused" | "expired" | "flagged";
  last_verified_at: string;
}

export interface ResourceTranslationRow {
  id: number;
  resource_id: number;
  lang: LangCode;
  title: string;
  plain_summary: string;
  what_to_bring: string;
  how_to_start_steps: string[];
}

export interface StarterPathRow {
  id: number;
  slug: string;
  category: CategoryCode;
  sort_order: number;
}

export interface StarterPathTranslationRow {
  id: number;
  starter_path_id: number;
  lang: LangCode;
  title: string;
  subtitle: string;
  steps_json: string[];
}

export interface MunicipalityRow {
  id: number;
  slug: string;
  name: string;
  county: string;
  state: string;
  zip_prefixes: string[];
}

export interface SocialFeedSourceRow {
  id: number;
  name: string;
  platform:
    | "bluesky"
    | "rss"
    | "ical"
    | "meta_graph"
    | "newsletter"
    | "community_social";
  handle_or_url: string;
  county: string;
  default_category: CategoryCode;
  description: string;
  is_active: boolean;
  last_synced_at: string | null;
  last_sync_status: string;
  items_imported: number;
}

export interface WorkerRunRow {
  id: number;
  trigger_source: "cron_schedule" | "manual_verifier" | "cli_worker";
  jobs_run: string[];
  feeds_scanned: number;
  posts_queued: number;
  links_checked: number;
  broken_links_found: number;
  irs_candidates_queued: number;
  status: "ok" | "partial" | "error";
  summary: string;
  duration_ms: number;
  created_at: string;
}

export interface HubDirectoryStats {
  total_resources: number;
  state_count: number;
  county_count: number;
  municipality_count: number;
  zip_count: number;
  hud_high_need_count: number;
  irs_ein_count: number;
  faith_based_count: number;
  active_events_count: number;
}

export interface LocationFacetRow {
  s: string; // state
  co: string; // county
  ci: string; // city
  n: number; // count
}

export interface MapPinRow {
  id: number;
  lat: number;
  lng: number;
  cat: CategoryCode;
  city: string;
  state: string;
  county: string;
  name: string;
  hud: boolean;
  phone: string | null;
  addr: string;
}

export interface ResolvedAreaInfo {
  label: string;
  city: string;
  state: string;
  lat: number;
  lng: number;
  radius_miles: number;
  mode: "city_radius" | "query_radius";
  corrected_from?: string | null;
}

export interface DirectoryQueryResult {
  total_count: number;
  resolved_area?: ResolvedAreaInfo | null;
  fuzzy_category?: CategoryCode | null;
  resources: ResourceRow[];
  translations: ResourceTranslationRow[];
}

export interface HubBundle {
  stats?: HubDirectoryStats;
  location_facets?: LocationFacetRow[];
  resources: ResourceRow[];
  translations: ResourceTranslationRow[];
  starter_paths: StarterPathRow[];
  starter_path_translations: StarterPathTranslationRow[];
  municipalities: MunicipalityRow[];
  social_feed_sources?: SocialFeedSourceRow[];
  recent_worker_runs?: WorkerRunRow[];
}

export type SourceChannel =
  | "manual_form"
  | "instagram_caption"
  | "facebook_post"
  | "whatsapp_flyer"
  | "bluesky_feed"
  | "rss_ical_feed"
  | "meta_partner_api"
  | "newsletter_email";

export interface IngestionSubmissionRow {
  id: number;
  submitted_by: string | null;
  input_type: "flyer_image" | "social_post" | "municipal_url" | "manual_entry";
  source_channel?: SourceChannel;
  org_name: string;
  category: CategoryCode;
  city: string;
  county: string;
  state?: string;
  address: string | null;
  phone: string | null;
  hours_summary: string | null;
  is_free: boolean;
  no_id_required: boolean;
  walk_in: boolean;
  is_faith_based?: boolean;
  irs_ein?: string | null;
  irs_ntee_code?: string | null;
  is_event?: boolean;
  event_starts_at?: string | null;
  event_ends_at?: string | null;
  languages_spoken: string[];
  raw_text: string;
  source_url: string | null;
  moderation_status: "pending" | "approved" | "rejected";
  auto_mod_score?: number;
  auto_mod_verdict?: "clean" | "needs_attention" | "quarantined";
  auto_mod_signals?: string[];
  published_resource_id: number | null;
  created_at: string;
}

export interface ContentReportRow {
  id: number;
  resource_id: number;
  reason:
    | "wrong_hours_or_closed"
    | "wrong_phone_or_link"
    | "confidential_address_exposed"
    | "scam_or_charging_money"
    | "harmful_or_inappropriate";
  details: string;
  lang: string;
  engine_risk_score: number;
  engine_verdict:
    | "watch_verify"
    | "escalate_priority"
    | "auto_paused"
    | "duplicate_ignored";
  engine_signals: string[];
  url_check_status: number | null;
  resolution_status: "open" | "dismissed" | "resolved_paused" | "resolved_edited";
  created_at: string;
}

export interface VerifierProfileRow {
  user_id: string;
  display_name: string;
  organization: string;
  role: "contributor" | "verifier" | "admin";
  assigned_states?: string[];
  assigned_counties?: string[];
  created_at: string;
}

export interface VolunteerSignupRow {
  id: number;
  user_id: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  roles: string[];
  languages: string[];
  counties: string[];
  cities: string;
  availability: "weekdays" | "evenings" | "weekends" | "flexible";
  resource_id: number | null;
  notes: string;
  status: "new" | "contacted" | "active" | "archived";
  created_at: string;
}

export interface FreshnessRadarData {
  flagged: {
    resource_id: number;
    org_name: string;
    city: string;
    last_verified_at: string;
    flag_count: number;
    latest_note: string | null;
    latest_flagged_at: string;
  }[];
  stale: {
    resource_id: number;
    org_name: string;
    city: string;
    county: string;
    last_verified_at: string;
  }[];
  upcoming_events: {
    resource_id: number;
    org_name: string;
    city: string;
    event_starts_at: string | null;
    event_ends_at: string | null;
  }[];
}

export interface UniversalSearchHit {
  entity_type: "starter_path" | "resource" | "municipality";
  entity_id: number;
  slug: string;
  category: string;
  title: string;
  subtitle: string;
  city: string;
  county: string;
  match_hint: string;
  rank: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cachedClient: ReturnType<typeof createClient<any>> | undefined;

/**
 * Browser-only Amplify Gen 3 Backend client singleton.
 * Guards against accidental server-side execution that could leak sessions across requests.
 */
export function getBackend() {
  if (typeof window === "undefined") {
    throw new Error("getBackend() is browser-only; use createClientFromEnv() on the server.");
  }
  if (!cachedClient) {
    const url = process.env.AMPLIFY_BACKEND_URL;
    const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
    if (!url || !key) {
      throw new Error(
        "Amplify backend environment variables are not configured. Run via `aws amplifygen3 local run` or deploy on AWS Amplify Gen 3."
      );
    }
    cachedClient = createClient(url, key);
  }
  return cachedClient;
}
