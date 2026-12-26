import crypto from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import { isCommunityHelpSignal, parseSocialCaption } from "./captionParser";
import { screenSubmissionContent } from "./autoModerator";
import type { CategoryCode } from "./config";
import type { SocialFeedSourceRow } from "./backend";

export type WorkerJobName = "feeds" | "links" | "irs_hud";

export interface WorkerRunResult {
  status: "ok" | "partial" | "error";
  jobsRun: WorkerJobName[];
  feedsScanned: number;
  postsQueued: number;
  linksChecked: number;
  brokenLinksFound: number;
  irsCandidatesQueued: number;
  durationMs: number;
  summary: string;
  details: string[];
}

const ALLOWED_RSS_HOSTS = new Set([
  "detroitmi.gov",
  "www.detroitmi.gov",
  "dearbornlibrary.org",
  "hamtramcklibrary.org",
  "www.forgottenharvest.org",
  "www.gcfb.org",
  "www.macombgov.org",
  "www.oakgov.com",
  "www.waynecounty.com",
  "www.hud.gov",
  "outliermedia.org",
  "www.bridgedetroit.com",
]);

const HUD_PRIORITY_ROTATION: { state: string; query: string; category: CategoryCode }[] = [
  { state: "MS", query: "Food", category: "food" },
  { state: "WV", query: "Shelter", category: "housing" },
  { state: "LA", query: "Food", category: "food" },
  { state: "AL", query: "Legal Aid", category: "legal" },
  { state: "TX", query: "Immigrant", category: "newcomer" },
  { state: "PA", query: "Clinic", category: "health" },
  { state: "OH", query: "Food", category: "food" },
  { state: "NM", query: "Clinic", category: "health" },
  { state: "AR", query: "Mission", category: "housing" },
  { state: "TN", query: "Refugee", category: "newcomer" },
  { state: "MD", query: "Recovery", category: "addiction" },
  { state: "MI", query: "Food", category: "food" },
];

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isSafePublicHttpsUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.includes(":")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function sanitizeDbSourceUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  return /^https?:\/\/[^\s@]+$/.test(trimmed) ? trimmed : null;
}

function inferFeedDefaultLocation(feed: SocialFeedSourceRow): {
  city: string;
  county: string;
  state: string;
} {
  const handle = feed.handle_or_url.toLowerCase();
  if (handle.includes("hud.gov")) {
    return { city: "Washington", county: "District of Columbia", state: "DC" };
  }
  if (handle.includes("feedingamerica.org")) {
    return { city: "Chicago", county: "Cook", state: "IL" };
  }
  return {
    city: "Detroit",
    county: feed.county === "Regional" ? "Wayne" : feed.county,
    state: "MI",
  };
}

function formatEin(raw: number | string | undefined): string {
  const digits = String(raw ?? "").replace(/\D/g, "").padStart(9, "0");
  if (digits.length !== 9) return "";
  return `${digits.slice(0, 2)}-${digits.slice(2)}`;
}

async function fetchBlueskyPublicPosts(handle: string) {
  const cleanHandle = handle.replace(/^@/, "").trim();
  if (!/^[a-zA-Z0-9.-]{3,120}$/.test(cleanHandle)) return [];
  const url = `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(cleanHandle)}&limit=10`;
  const res = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(5000),
    cache: "no-store",
  });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    feed?: { post?: { uri?: string; record?: { text?: string } } }[];
  };
  return (json.feed ?? [])
    .filter((e) => e.post?.uri && e.post?.record?.text)
    .map((e) => {
      const uri = String(e.post!.uri);
      const rkey = uri.split("/").pop() ?? "";
      return {
        externalId: `bsky:${uri}`,
        text: String(e.post!.record!.text).trim(),
        url: rkey
          ? `https://bsky.app/profile/${encodeURIComponent(cleanHandle)}/post/${encodeURIComponent(rkey)}`
          : null,
        channel: "bluesky_feed" as const,
      };
    });
}

async function fetchAllowlistedRss(feedUrl: string) {
  const parsed = new URL(feedUrl);
  if (parsed.protocol !== "https:" || !ALLOWED_RSS_HOSTS.has(parsed.hostname)) {
    return [];
  }
  const res = await fetch(parsed.toString(), {
    headers: { accept: "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(5000),
    cache: "no-store",
  });
  if (!res.ok) return [];
  const xml = await res.text();
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const posts: {
    externalId: string;
    text: string;
    url: string | null;
    channel: "rss_ical_feed";
  }[] = [];

  for (const item of items.slice(0, 12)) {
    const title = decodeXmlEntities(item.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
    const desc = decodeXmlEntities(
      item.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] ?? ""
    );
    const link = decodeXmlEntities(item.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ?? "");
    const guid = decodeXmlEntities(item.match(/<guid[^>]*>([\s\S]*?)<\/guid>/i)?.[1] ?? link);
    const combined = [title, desc].filter(Boolean).join(" — ");
    if (!combined || !guid) continue;
    posts.push({
      externalId: `rss:${guid.slice(0, 180)}`,
      text: combined.slice(0, 1500),
      url: link.startsWith("https://") ? link : parsed.origin,
      channel: "rss_ical_feed",
    });
  }
  return posts;
}

/**
 * Unified, AWS-SigV4-authenticated Ingestion & Freshness Worker.
 * Designed to run identically from Next.js /api/workers/ingest, AWS Lambda, or a CLI script.
 */
export async function runIngestionWorker(options: {
  backendUrl: string;
  triggerSource: "cron_schedule" | "manual_verifier" | "cli_worker";
  jobs?: WorkerJobName[];
}): Promise<WorkerRunResult> {
  const startedAt = Date.now();
  const jobsRun: WorkerJobName[] =
    options.jobs && options.jobs.length > 0
      ? options.jobs
      : ["feeds", "links", "irs_hud"];

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const admin = createClient<any>(options.backendUrl, {
    awsCredentialsProvider: fromNodeProviderChain(),
  });

  let feedsScanned = 0;
  let postsQueued = 0;
  let linksChecked = 0;
  let brokenLinksFound = 0;
  let irsCandidatesQueued = 0;
  let partialError = false;
  const details: string[] = [];

  // Pre-load existing external_post_ids so we deduplicate cleanly without hitting
  // PostgreSQL 42P10 (ON CONFLICT against partial unique index ingestion_submissions_external_post_uidx).
  const { data: existingExternalRows } = await admin
    .from("ingestion_submissions")
    .select("external_post_id")
    .not("external_post_id", "is", null);

  const knownExternalIds = new Set(
    ((existingExternalRows ?? []) as { external_post_id: string }[]).map(
      (r) => r.external_post_id
    )
  );

  // JOB 1: Live Social & Civic Feed Ingestion (Bluesky AT-Protocol + Allowlisted RSS)
  if (jobsRun.includes("feeds")) {
    try {
      const { data: feeds } = await admin
        .from("social_feed_sources")
        .select("*")
        .eq("is_active", true)
        .in("platform", ["bluesky", "rss"]);

      for (const feed of (feeds ?? []) as SocialFeedSourceRow[]) {
        // Skip the JSON IRS API connector inside the RSS loop (handled by Job 3 irs_hud)
        if (feed.handle_or_url.includes("propublica.org/nonprofits/api")) continue;
        feedsScanned += 1;
        try {
          const posts =
            feed.platform === "bluesky"
              ? await fetchBlueskyPublicPosts(feed.handle_or_url)
              : await fetchAllowlistedRss(feed.handle_or_url);

          const matched = posts.filter((p) => isCommunityHelpSignal(p.text)).slice(0, 4);
          let importedForFeed = 0;
          const fallbackLoc = inferFeedDefaultLocation(feed);

          for (const post of matched) {
            if (knownExternalIds.has(post.externalId)) continue;
            const parsed = parseSocialCaption(post.text);
            const screen = screenSubmissionContent({
              orgName: parsed.orgName,
              rawText: post.text,
              address: parsed.address,
              sourceUrl: post.url ?? parsed.sourceUrl,
              phone: parsed.phone,
              category: parsed.category || feed.default_category,
            });
            if (screen.verdict === "quarantined") continue;

            const hasLocalCityMatch = parsed.extractedFields.some(
              (f) => f.includes("County)") || f.startsWith("ZIP ")
            );
            const resolvedCity = hasLocalCityMatch ? parsed.city : fallbackLoc.city;
            const resolvedCounty = hasLocalCityMatch ? parsed.county : fallbackLoc.county;
            const resolvedState = hasLocalCityMatch ? "MI" : fallbackLoc.state;
            const cleanSourceUrl = sanitizeDbSourceUrl(post.url || parsed.sourceUrl);

            const { error } = await admin.from("ingestion_submissions").insert({
              input_type: "social_post",
              source_channel: post.channel,
              external_post_id: post.externalId,
              org_name: parsed.orgName.slice(0, 180),
              category: parsed.category || feed.default_category,
              city: resolvedCity,
              county: resolvedCounty,
              state: resolvedState,
              address: parsed.address || `${resolvedCity}, ${resolvedState}`,
              phone: parsed.phone || null,
              hours_summary: parsed.hoursSummary || "See synced civic post for exact hours",
              is_free: parsed.isFree,
              no_id_required: parsed.noIdRequired,
              walk_in: parsed.walkIn,
              is_event: parsed.isEvent,
              event_starts_at: parsed.eventStartsAt
                ? new Date(parsed.eventStartsAt).toISOString()
                : null,
              event_ends_at: parsed.eventEndsAt
                ? new Date(parsed.eventEndsAt).toISOString()
                : null,
              languages_spoken: parsed.languagesSpoken,
              raw_text: post.text.slice(0, 3900),
              source_url: cleanSourceUrl,
              auto_mod_score: screen.score,
              auto_mod_verdict: screen.verdict,
              auto_mod_signals: screen.signals,
              moderation_status: "pending",
            });
            if (!error) {
              knownExternalIds.add(post.externalId);
              importedForFeed += 1;
              postsQueued += 1;
            } else if (error.code !== "23505") {
              partialError = true;
              details.push(`${feed.name} insert warning: ${error.message.slice(0, 120)}`);
            }
          }

          await admin
            .from("social_feed_sources")
            .update({
              last_synced_at: new Date().toISOString(),
              last_sync_status: `worker synced (${posts.length} scanned, ${importedForFeed} queued)`,
              items_imported: (feed.items_imported ?? 0) + importedForFeed,
            })
            .eq("id", feed.id);

          details.push(`${feed.name}: ${posts.length} scanned, ${importedForFeed} queued`);
        } catch {
          partialError = true;
          details.push(`${feed.name}: timeout or transient upstream error`);
        }
      }
    } catch {
      partialError = true;
      details.push("Feed sync job encountered a database error");
    }
  }

  // JOB 2: SSRF-Safe Dead-Link & Freshness Sweeper (checks rotating batch of 12 resources)
  if (jobsRun.includes("links")) {
    try {
      const { data: rows } = await admin
        .from("resources")
        .select("id, org_name, source_url, recently_reported")
        .eq("status", "verified")
        .order("last_verified_at", { ascending: true })
        .limit(12);

      const batch = (rows ?? []) as {
        id: number;
        org_name: string;
        source_url: string;
        recently_reported: boolean;
      }[];

      const workerHash = crypto
        .createHash("sha256")
        .update(`worker-link-sweep|${new Date().toISOString().slice(0, 10)}`)
        .digest("hex")
        .slice(0, 40);

      await Promise.all(
        batch.map(async (item) => {
          if (!isSafePublicHttpsUrl(item.source_url)) return;
          linksChecked += 1;
          try {
            const res = await fetch(item.source_url, {
              method: "HEAD",
              redirect: "manual",
              signal: AbortSignal.timeout(3500),
              cache: "no-store",
            });
            if (res.status === 404 || res.status === 410) {
              brokenLinksFound += 1;
              await admin.from("content_reports").insert({
                resource_id: item.id,
                reason: "wrong_phone_or_link",
                details: `Automated link sweeper received HTTP ${res.status} from ${item.source_url}`,
                reporter_hash: workerHash,
                lang: "en",
                engine_risk_score: 60,
                engine_verdict: "escalate_priority",
                engine_signals: [`Automated worker detected HTTP ${res.status} dead link`],
                url_check_status: res.status,
                resolution_status: "open",
              });
              if (!item.recently_reported) {
                await admin
                  .from("resources")
                  .update({ recently_reported: true })
                  .eq("id", item.id);
              }
            }
          } catch {
            // Ignore transient network timeouts — never flag on temporary slowness
          }
        })
      );
      details.push(`Link sweep: ${linksChecked} checked, ${brokenLinksFound} dead (404/410)`);
    } catch {
      partialError = true;
      details.push("Link sweep job failed");
    }
  }

  // JOB 3: 50-State HUD High-Need IRS 501(c)(3) Discovery Sweep (rotates by 6-hour window)
  if (jobsRun.includes("irs_hud")) {
    try {
      const slot = Math.floor(Date.now() / (6 * 3600 * 1000)) % HUD_PRIORITY_ROTATION.length;
      const target = HUD_PRIORITY_ROTATION[slot];
      const apiUrl = `https://projects.propublica.org/nonprofits/api/v2/search.json?q=${encodeURIComponent(
        target.query
      )}&state%5Bid%5D=${target.state}&c_code%5Bid%5D=3`;

      const res = await fetch(apiUrl, {
        headers: { accept: "application/json", "user-agent": "FirstHelpWorker/1.0" },
        signal: AbortSignal.timeout(6000),
        cache: "no-store",
      });

      if (res.ok) {
        const json = (await res.json()) as {
          organizations?: {
            ein?: number | string;
            name?: string;
            city?: string;
            state?: string;
            ntee_code?: string | null;
          }[];
        };
        const { data: existingEins } = await admin
          .from("resources")
          .select("irs_ein")
          .not("irs_ein", "is", null);

        const knownEins = new Set(
          ((existingEins ?? []) as { irs_ein: string }[]).map((r) => r.irs_ein)
        );

        for (const org of (json.organizations ?? []).slice(0, 12)) {
          if (irsCandidatesQueued >= 3) break;
          const ein = formatEin(org.ein);
          const name = String(org.name ?? "").trim().slice(0, 180);
          const city = String(org.city ?? "").trim();
          const st = String(org.state ?? target.state).trim().toUpperCase();
          const extId = `irs:${ein}`;
          if (
            !/^\d{2}-\d{7}$/.test(ein) ||
            !/^[A-Z]{2}$/.test(st) ||
            !name ||
            !city ||
            knownEins.has(ein) ||
            knownExternalIds.has(extId)
          ) {
            continue;
          }

          const isFaith =
            /\b(catholic|islamic|muslim|jewish|lutheran|baptist|church|mosque|mission|ministries|salvation|st\.?\s*vincent)\b/i.test(
              name
            );

          const { error } = await admin.from("ingestion_submissions").insert({
            input_type: "municipal_url",
            source_channel: "rss_ical_feed",
            external_post_id: extId,
            org_name: name,
            category: target.category,
            city,
            county: "Regional",
            state: st,
            address: `${city}, ${st} (Verify walk-in address before publishing)`,
            phone: null,
            hours_summary: "Verify walk-in hours & phone from official organization site",
            is_free: true,
            no_id_required: true,
            walk_in: false,
            is_faith_based: isFaith,
            irs_ein: ein,
            irs_ntee_code: org.ntee_code ? String(org.ntee_code).slice(0, 12) : null,
            languages_spoken: ["en"],
            raw_text: `Auto-discovered IRS 501(c)(3) candidate in HUD High-Need state ${st} (EIN ${ein}${
              org.ntee_code ? `, NTEE ${org.ntee_code}` : ""
            }). Confirm phone, hours, and public walk-in address before publishing.`,
            source_url: `https://projects.propublica.org/nonprofits/organizations/${ein.replace("-", "")}`,
            auto_mod_score: 20,
            auto_mod_verdict: "needs_attention",
            auto_mod_signals: [
              `IRS 501(c)(3) Verified (EIN ${ein}) — confirm local hours & phone before publishing`,
            ],
            moderation_status: "pending",
          });

          if (!error) {
            irsCandidatesQueued += 1;
            knownEins.add(ein);
            knownExternalIds.add(extId);
          } else if (error.code !== "23505") {
            partialError = true;
            details.push(`IRS insert warning (${ein}): ${error.message.slice(0, 120)}`);
          }
        }
        details.push(
          `IRS HUD sweep (${target.state} · ${target.query}): ${irsCandidatesQueued} new 501(c)(3) candidates queued`
        );
      } else if (res.status === 404) {
        details.push(`IRS HUD sweep (${target.state} · ${target.query}): 0 matching records returned`);
      } else {
        partialError = true;
        details.push(`IRS HUD sweep (${target.state} · ${target.query}): upstream HTTP ${res.status}`);
      }
    } catch {
      partialError = true;
      details.push("IRS HUD discovery sweep timed out");
    }
  }

  const durationMs = Date.now() - startedAt;
  const status: "ok" | "partial" | "error" = partialError ? "partial" : "ok";
  const summary = `${feedsScanned} feeds scanned, ${postsQueued} posts queued, ${linksChecked} links checked (${brokenLinksFound} dead), ${irsCandidatesQueued} IRS 501(c)(3) candidates queued.`;

  await admin.from("worker_runs").insert({
    trigger_source: options.triggerSource,
    jobs_run: jobsRun,
    feeds_scanned: feedsScanned,
    posts_queued: postsQueued,
    links_checked: linksChecked,
    broken_links_found: brokenLinksFound,
    irs_candidates_queued: irsCandidatesQueued,
    status,
    summary: summary.slice(0, 400),
    duration_ms: durationMs,
  });

  return {
    status,
    jobsRun,
    feedsScanned,
    postsQueued,
    linksChecked,
    brokenLinksFound,
    irsCandidatesQueued,
    durationMs,
    summary,
    details,
  };
}
