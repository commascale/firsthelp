import { NextResponse } from "next/server";
import { isCommunityHelpSignal, parseSocialCaption } from "@/lib/captionParser";
import type { SocialFeedSourceRow } from "@/lib/backend";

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

interface RawSocialPost {
  externalId: string;
  text: string;
  url: string | null;
  channel: "bluesky_feed" | "rss_ical_feed" | "meta_partner_api";
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchBlueskyPosts(handle: string): Promise<RawSocialPost[]> {
  const cleanHandle = handle.replace(/^@/, "").trim();
  if (!/^[a-zA-Z0-9.-]{3,120}$/.test(cleanHandle)) {
    throw new Error("Invalid Bluesky handle format.");
  }
  const url = `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(cleanHandle)}&limit=12`;
  const res = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Bluesky API returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    feed?: {
      post?: {
        uri?: string;
        record?: { text?: string };
      };
    }[];
  };

  const posts: RawSocialPost[] = [];
  for (const entry of json.feed ?? []) {
    const uri = entry.post?.uri;
    const text = entry.post?.record?.text?.trim();
    if (!uri || !text) continue;
    const rkey = uri.split("/").pop() ?? "";
    const postUrl = rkey
      ? `https://bsky.app/profile/${encodeURIComponent(cleanHandle)}/post/${encodeURIComponent(rkey)}`
      : null;
    posts.push({
      externalId: `bsky:${uri}`,
      text,
      url: postUrl,
      channel: "bluesky_feed",
    });
  }
  return posts;
}

async function fetchRssPosts(feedUrl: string): Promise<RawSocialPost[]> {
  const parsed = new URL(feedUrl);
  if (parsed.protocol !== "https:" || !ALLOWED_RSS_HOSTS.has(parsed.hostname)) {
    throw new Error(`RSS host "${parsed.hostname}" is not on the civic allowlist.`);
  }
  const res = await fetch(parsed.toString(), {
    headers: { accept: "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`RSS feed returned HTTP ${res.status}`);
  }
  const xml = await res.text();
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const posts: RawSocialPost[] = [];

  for (const item of items.slice(0, 15)) {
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

async function fetchMetaPartnerPosts(pageRef: string): Promise<RawSocialPost[]> {
  const token = process.env.META_PAGE_ACCESS_TOKEN;
  if (!token) {
    throw new Error(
      "Meta Partner Page token not configured. Run `aws amplifygen3 var set META_PAGE_ACCESS_TOKEN --secret` with an opt-in nonprofit Page token to enable live Facebook/Instagram Page syncing."
    );
  }
  const pageId = pageRef.replace(/^meta-partner:\/\//, "").trim();
  if (!/^[a-zA-Z0-9._-]{2,80}$/.test(pageId)) {
    throw new Error("Invalid Meta Partner Page ID.");
  }
  const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/posts?fields=id,message,permalink_url&limit=10`;
  const res = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Meta Graph API returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    data?: { id?: string; message?: string; permalink_url?: string }[];
  };
  return (json.data ?? [])
    .filter((p) => p.id && p.message)
    .map((p) => ({
      externalId: `meta:${p.id}`,
      text: String(p.message).slice(0, 1800),
      url: p.permalink_url?.startsWith("https://") ? p.permalink_url : null,
      channel: "meta_partner_api" as const,
    }));
}

export async function POST(request: Request) {
  const backendUrl = process.env["AMPLIFY_BACKEND_URL"];
  const publishableKey = process.env["AMPLIFY_BACKEND_PUBLISHABLE_KEY"];
  if (!backendUrl || !publishableKey) {
    return NextResponse.json(
      { error: "Amplify backend environment is not configured." },
      { status: 500 }
    );
  }

  // 1. Authenticate caller JWT & enforce verifier role via Postgres RLS
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return NextResponse.json(
      { error: "Authorized verifier login required to sync social feeds." },
      { status: 401 }
    );
  }

  const profileRes = await fetch(
    `${backendUrl}/rest/verifier_profiles?select=user_id,role`,
    {
      headers: {
        apikey: publishableKey,
        authorization: authHeader,
      },
      cache: "no-store",
    }
  );
  if (!profileRes.ok) {
    return NextResponse.json({ error: "Invalid or expired session." }, { status: 401 });
  }
  const profiles = (await profileRes.json()) as { user_id: string; role: string }[];
  const caller = profiles[0];
  if (!caller || (caller.role !== "verifier" && caller.role !== "admin")) {
    return NextResponse.json(
      { error: "Only administrator-approved verifiers can trigger social feed syncs." },
      { status: 403 }
    );
  }

  // 2. Read requested feed source ID from public.social_feed_sources
  const body = (await request.json().catch(() => ({}))) as { feedId?: number };
  if (typeof body.feedId !== "number") {
    return NextResponse.json({ error: "Missing feedId." }, { status: 400 });
  }

  const feedRes = await fetch(
    `${backendUrl}/rest/social_feed_sources?id=eq.${body.feedId}&select=*`,
    {
      headers: { apikey: publishableKey, authorization: authHeader },
      cache: "no-store",
    }
  );
  const feeds = (await feedRes.json().catch(() => [])) as SocialFeedSourceRow[];
  const feed = feeds[0];
  if (!feed) {
    return NextResponse.json({ error: "Social feed connector not found." }, { status: 404 });
  }

  // 3. Fetch live posts from the sanctioned connector
  let rawPosts: RawSocialPost[] = [];
  try {
    if (feed.platform === "bluesky") {
      rawPosts = await fetchBlueskyPosts(feed.handle_or_url);
    } else if (feed.platform === "rss") {
      rawPosts = await fetchRssPosts(feed.handle_or_url);
    } else if (feed.platform === "meta_graph") {
      rawPosts = await fetchMetaPartnerPosts(feed.handle_or_url);
    } else {
      return NextResponse.json({
        ok: true,
        scanned: 0,
        imported: 0,
        message: `${feed.name} is an active manual/inbound intake channel — no remote pull needed.`,
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Social feed sync failed.";
    await fetch(`${backendUrl}/rest/social_feed_sources?id=eq.${feed.id}`, {
      method: "PATCH",
      headers: {
        apikey: publishableKey,
        authorization: authHeader,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        last_synced_at: new Date().toISOString(),
        last_sync_status: msg.slice(0, 115),
      }),
    }).catch(() => {});
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  // 4. Filter for community-help signals, parse structured fields, and queue pending submissions
  const matched = rawPosts.filter((p) => isCommunityHelpSignal(p.text));
  let imported = 0;

  const existingRes = await fetch(
    `${backendUrl}/rest/ingestion_submissions?select=external_post_id&external_post_id=not.is.null`,
    {
      headers: { apikey: publishableKey, authorization: authHeader },
      cache: "no-store",
    }
  );
  const existingIds = new Set(
    (((await existingRes.json().catch(() => [])) as { external_post_id: string }[]) ?? []).map(
      (r) => r.external_post_id
    )
  );

  for (const post of matched.slice(0, 6)) {
    if (existingIds.has(post.externalId)) continue;
    const parsed = parseSocialCaption(post.text);
    const rawUrl = (post.url || parsed.sourceUrl || "").trim();
    const safeUrl = /^https?:\/\/[^\s@]+$/.test(rawUrl) ? rawUrl : null;

    const insRes = await fetch(`${backendUrl}/rest/ingestion_submissions`, {
      method: "POST",
      headers: {
        apikey: publishableKey,
        authorization: authHeader,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        submitted_by: caller.user_id,
        input_type: "social_post",
        source_channel: post.channel,
        external_post_id: post.externalId,
        org_name: parsed.orgName.slice(0, 180),
        category: parsed.category || feed.default_category,
        city: parsed.city,
        county: feed.county === "Regional" ? parsed.county : feed.county,
        state: "MI",
        address: parsed.address || `${parsed.city}, MI`,
        phone: parsed.phone || null,
        hours_summary: parsed.hoursSummary || "See synced social post for exact hours",
        is_free: parsed.isFree,
        no_id_required: parsed.noIdRequired,
        walk_in: parsed.walkIn,
        is_event: parsed.isEvent,
        event_starts_at: parsed.eventStartsAt ? new Date(parsed.eventStartsAt).toISOString() : null,
        event_ends_at: parsed.eventEndsAt ? new Date(parsed.eventEndsAt).toISOString() : null,
        languages_spoken: parsed.languagesSpoken,
        raw_text: post.text.slice(0, 3900),
        source_url: safeUrl,
        moderation_status: "pending",
      }),
    });
    if (insRes.ok) {
      existingIds.add(post.externalId);
      imported += 1;
    }
  }

  // 5. Record sync timestamp & status on social_feed_sources
  await fetch(`${backendUrl}/rest/social_feed_sources?id=eq.${feed.id}`, {
    method: "PATCH",
    headers: {
      apikey: publishableKey,
      authorization: authHeader,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      last_synced_at: new Date().toISOString(),
      last_sync_status: `synced (${rawPosts.length} scanned, ${imported} queued)`,
      items_imported: (feed.items_imported ?? 0) + imported,
    }),
  }).catch(() => {});

  return NextResponse.json({
    ok: true,
    scanned: rawPosts.length,
    matched: matched.length,
    imported,
    message:
      imported > 0
        ? `Scanned ${rawPosts.length} live posts and queued ${imported} community-help items for verifier approval.`
        : `Scanned ${rawPosts.length} live posts from ${feed.name} (${matched.length} community-help matches; already up to date).`,
  });
}
