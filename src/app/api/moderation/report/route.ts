import crypto from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";
import {
  evaluateContentReport,
  type ReportReason,
} from "@/lib/autoModerator";
import { VALID_LANG_CODES, type CategoryCode } from "@/lib/config";

const VALID_REASONS = new Set<ReportReason>([
  "wrong_hours_or_closed",
  "wrong_phone_or_link",
  "confidential_address_exposed",
  "scam_or_charging_money",
  "harmful_or_inappropriate",
]);

const VALID_LANGS = new Set<string>(VALID_LANG_CODES);

function computeReporterHash(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for") ?? "";
  const ip =
    fwd.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "anonymous-local";
  const ua = (request.headers.get("user-agent") ?? "").slice(0, 80);
  const daySalt = new Date().toISOString().slice(0, 10);
  return crypto
    .createHash("sha256")
    .update(`${ip}|${ua}|${daySalt}|firsthelp-mod`)
    .digest("hex")
    .slice(0, 40);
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

async function checkStoredSourceUrl(sourceUrl: string): Promise<number | null> {
  if (!isSafePublicHttpsUrl(sourceUrl)) return null;
  try {
    const res = await fetch(sourceUrl, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    return res.status;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const backendUrl = process.env["AMPLIFY_BACKEND_URL"];
  if (!backendUrl) {
    return NextResponse.json(
      { error: "Moderation backend is not configured." },
      { status: 500 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    resourceId?: unknown;
    reason?: unknown;
    details?: unknown;
    lang?: unknown;
  };

  const resourceId = Number(body.resourceId);
  if (!Number.isInteger(resourceId) || resourceId <= 0) {
    return NextResponse.json({ error: "Invalid resourceId." }, { status: 400 });
  }

  const reason = String(body.reason ?? "") as ReportReason;
  if (!VALID_REASONS.has(reason)) {
    return NextResponse.json({ error: "Select a valid report reason." }, { status: 400 });
  }

  const details = String(body.details ?? "").trim().slice(0, 500);
  const lang = VALID_LANGS.has(String(body.lang ?? "en"))
    ? String(body.lang)
    : "en";
  const reporterHash = computeReporterHash(request);

  // Server-side SigV4 service_role client (no secret key; uses Amplify's scoped amplifygen3:Connect role)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const admin = createClient<any>(backendUrl, {
    awsCredentialsProvider: fromNodeProviderChain(),
  });

  // 1. Load target resource
  const { data: resRow, error: resErr } = await admin
    .from("resources")
    .select(
      "id, org_name, category, source_url, source_type, is_confidential_location, status"
    )
    .eq("id", resourceId)
    .maybeSingle();

  if (resErr || !resRow) {
    return NextResponse.json({ error: "Listing not found." }, { status: 404 });
  }

  // 2. Anti-abuse rate limit (max 6 reports per reporter_hash in last 60 minutes)
  const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  const { count: hourlyCount } = await admin
    .from("content_reports")
    .select("id", { count: "exact", head: true })
    .eq("reporter_hash", reporterHash)
    .gte("created_at", oneHourAgo);

  if ((hourlyCount ?? 0) >= 6) {
    return NextResponse.json(
      { error: "Too many reports submitted recently. Please try again later." },
      { status: 429 }
    );
  }

  // 3. 24-hour per-resource deduplication (prevents single-actor ballot stuffing)
  const dayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { data: dupRows } = await admin
    .from("content_reports")
    .select("id")
    .eq("resource_id", resourceId)
    .eq("reporter_hash", reporterHash)
    .gte("created_at", dayAgo)
    .limit(1);

  if (Array.isArray(dupRows) && dupRows.length > 0) {
    return NextResponse.json({
      ok: true,
      verdict: "duplicate_ignored",
      riskScore: 0,
      message: "You already reported this listing today — it is already in the review queue.",
    });
  }

  // 4. Count distinct independent reporters for this listing over the last 7 days
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const { data: recentRows } = await admin
    .from("content_reports")
    .select("reporter_hash")
    .eq("resource_id", resourceId)
    .eq("resolution_status", "open")
    .gte("created_at", sevenDaysAgo);

  const uniqueHashes = new Set<string>(
    ((recentRows ?? []) as { reporter_hash: string }[]).map((r) => r.reporter_hash)
  );
  uniqueHashes.add(reporterHash);

  // 5. Optional live source URL check on freshness/broken-link reports
  const urlCheckStatus =
    reason === "wrong_hours_or_closed" || reason === "wrong_phone_or_link"
      ? await checkStoredSourceUrl(String(resRow.source_url ?? ""))
      : null;

  // 6. Run deterministic Auto-Moderation Engine
  const evaluation = evaluateContentReport({
    reason,
    details,
    resourceCategory: resRow.category as CategoryCode,
    resourceSourceType: resRow.source_type as
      | "municipal"
      | "county"
      | "nonprofit_site"
      | "social_flyer",
    isConfidentialLocation: Boolean(resRow.is_confidential_location),
    distinctReporters7d: uniqueHashes.size,
    urlCheckStatus,
  });

  // 7. Persist report + apply automated action + immutable verification log
  const { error: insertErr } = await admin.from("content_reports").insert({
    resource_id: resourceId,
    reason,
    details,
    reporter_hash: reporterHash,
    lang,
    engine_risk_score: evaluation.riskScore,
    engine_verdict: evaluation.verdict,
    engine_signals: evaluation.signals,
    url_check_status: urlCheckStatus,
    resolution_status: "open",
  });

  if (insertErr) {
    return NextResponse.json(
      { error: "Could not record report right now." },
      { status: 500 }
    );
  }

  if (evaluation.shouldAutoPause && resRow.status === "verified") {
    await admin
      .from("resources")
      .update({ status: "paused", recently_reported: false })
      .eq("id", resourceId);

    await admin.from("verification_logs").insert({
      resource_id: resourceId,
      action: "auto_paused",
      note: `Auto-Moderation Engine (risk ${evaluation.riskScore}/100): ${evaluation.signals.join("; ")}`,
    });

    try {
      revalidateTag("hub-bundle", "max");
    } catch {
      // Ignore revalidation errors outside Next cache context
    }
  } else {
    if (evaluation.shouldMarkRecentlyReported && resRow.status === "verified") {
      await admin
        .from("resources")
        .update({ recently_reported: true })
        .eq("id", resourceId);
      try {
        revalidateTag("hub-bundle", "max");
      } catch {
        // Ignore
      }
    }

    await admin.from("verification_logs").insert({
      resource_id: resourceId,
      action: "flagged_outdated",
      note: `Report (${reason}, risk ${evaluation.riskScore}/100): ${details || evaluation.signals[0] || "Submitted anonymously"}`,
    });
  }

  return NextResponse.json({
    ok: true,
    verdict: evaluation.verdict,
    riskScore: evaluation.riskScore,
    signals: evaluation.signals,
    autoPaused: evaluation.shouldAutoPause,
    message: evaluation.userFacingSummary,
  });
}
