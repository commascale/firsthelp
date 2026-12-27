"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getBackend,
  type ContentReportRow,
  type FreshnessRadarData,
  type IngestionSubmissionRow,
  type ResourceRow,
  type SocialFeedSourceRow,
  type VerifierProfileRow,
  type VolunteerSignupRow,
  type WorkerRunRow,
} from "@/lib/backend";
import { clearCachedBundle } from "@/lib/hubData";
import {
  cleanPublicFeedDescription,
  formatShortDate,
  formatEngineVerdict,
  formatModerationStatus,
  formatPlatformLabel,
  formatReportReason,
  formatSourceChannel,
  formatSyncStatus,
} from "@/lib/formatters";
import { revalidateHubCache } from "@/app/actions";
import { AppShell } from "@/components/AppShell";
import { AuthGateCard, type AuthenticatedUser } from "@/components/AuthGateCard";

const CITY_DEFAULT_COORDS: Record<string, [number, number]> = {
  detroit: [42.3314, -83.0458],
  dearborn: [42.3223, -83.1763],
  hamtramck: [42.3928, -83.0496],
  warren: [42.5145, -83.0147],
  "sterling heights": [42.5803, -83.0302],
  pontiac: [42.6389, -83.291],
  "oak park": [42.4595, -83.1827],
  "clinton township": [42.5869, -82.9199],
  "mount clemens": [42.5973, -82.878],
  troy: [42.6064, -83.1498],
  plymouth: [42.3714, -83.4702],
  wayne: [42.2814, -83.3863],
};

interface SafetyCheckState {
  phoneVerified: boolean;
  sourceVerified: boolean;
  isConfidential: boolean;
}

interface ResourceEditDraft {
  hours_summary: string;
  phone: string;
  address: string;
  is_confidential_location: boolean;
  note: string;
}

function canModerateLocally(
  profile: VerifierProfileRow | null,
  state?: string,
  county?: string
): boolean {
  if (!profile) return false;
  if (profile.role === "admin") return true;
  if (profile.role !== "verifier") return false;
  const states = profile.assigned_states ?? [];
  const counties = profile.assigned_counties ?? [];
  const stateOk =
    states.length === 0 || states.includes((state || "MI").toUpperCase());
  const countyOk =
    counties.length === 0 || (county ? counties.includes(county) : true);
  return stateOk && countyOk;
}

function formatScopeLabel(profile: VerifierProfileRow | null): string {
  if (!profile) return "";
  if (profile.role === "admin") return "National (all states)";
  if (profile.role !== "verifier") return "Own submissions";
  const states = profile.assigned_states ?? [];
  const counties = profile.assigned_counties ?? [];
  const statePart = states.length === 0 ? "All states" : states.join(", ");
  const countyPart = counties.length === 0 ? "all counties" : counties.join(", ");
  return `${statePart} (${countyPart})`;
}

export default function VerifyPortalPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [profile, setProfile] = useState<VerifierProfileRow | null>(null);

  const [submissions, setSubmissions] = useState<IngestionSubmissionRow[]>([]);
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [socialFeeds, setSocialFeeds] = useState<SocialFeedSourceRow[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerSignupRow[]>([]);
  const [contentReports, setContentReports] = useState<ContentReportRow[]>([]);
  const [workerRuns, setWorkerRuns] = useState<WorkerRunRow[]>([]);
  const [radar, setRadar] = useState<FreshnessRadarData | null>(null);
  const [runningWorker, setRunningWorker] = useState(false);

  const [safetyChecks, setSafetyChecks] = useState<Record<number, SafetyCheckState>>({});
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<ResourceEditDraft | null>(null);
  const [dirSearch, setDirSearch] = useState("");
  const [dirStatusFilter, setDirStatusFilter] = useState<"all" | "paused">("all");

  const [portalMessage, setPortalMessage] = useState<string | null>(null);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [syncingFeedId, setSyncingFeedId] = useState<number | null>(null);

  const isVerifier = profile?.role === "verifier" || profile?.role === "admin";
  const pendingCount = submissions.filter((s) => s.moderation_status === "pending").length;
  const pausedCount = resources.filter((r) => r.status === "paused").length;

  const filteredDirectory = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return resources.filter((r) => {
      if (dirStatusFilter === "paused" && r.status !== "paused") return false;
      if (q) {
        return (
          r.org_name.toLowerCase().includes(q) ||
          r.city.toLowerCase().includes(q) ||
          r.county.toLowerCase().includes(q) ||
          r.state.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [resources, dirSearch, dirStatusFilter]);

  const loadModeratorData = useCallback(async (verifierAllowed: boolean) => {
    setPortalError(null);
    const backend = getBackend();
    const [subRes, resRes, feedRes] = await Promise.all([
      backend
        .from("ingestion_submissions")
        .select(
          "id, submitted_by, input_type, source_channel, org_name, category, city, county, state, address, phone, hours_summary, is_free, no_id_required, walk_in, is_event, event_starts_at, event_ends_at, languages_spoken, raw_text, source_url, moderation_status, auto_mod_score, auto_mod_verdict, auto_mod_signals, published_resource_id, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(30),
      backend
        .from("resources")
        .select(
          "id, slug, org_name, category, address, city, county, state, lat, lng, is_confidential_location, phone, website_url, source_url, source_type, hours_summary, is_free, no_id_required, walk_in, is_event, event_starts_at, event_ends_at, languages_spoken, status, last_verified_at"
        )
        .order("last_verified_at", { ascending: false })
        .limit(100),
      backend
        .from("social_feed_sources")
        .select(
          "id, name, platform, handle_or_url, county, default_category, description, is_active, last_synced_at, last_sync_status, items_imported"
        )
        .order("id", { ascending: true }),
    ]);

    if (subRes.error) {
      setPortalError(subRes.error.message || "Could not load submissions.");
    } else {
      setSubmissions((subRes.data ?? []) as IngestionSubmissionRow[]);
    }

    if (resRes.error) {
      setPortalError(resRes.error.message || "Could not load directory listings.");
    } else {
      setResources((resRes.data ?? []) as ResourceRow[]);
    }

    if (!feedRes.error) {
      setSocialFeeds((feedRes.data ?? []) as SocialFeedSourceRow[]);
    }

    if (verifierAllowed) {
      const [radarRes, volRes, repRes, wrkRes] = await Promise.all([
        backend.rpc("get_verifier_freshness_radar"),
        backend
          .from("volunteer_signups")
          .select(
            "id, user_id, full_name, email, phone, roles, languages, counties, cities, availability, resource_id, notes, status, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(30),
        backend
          .from("content_reports")
          .select(
            "id, resource_id, reason, details, lang, engine_risk_score, engine_verdict, engine_signals, url_check_status, resolution_status, created_at"
          )
          .eq("resolution_status", "open")
          .order("engine_risk_score", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(30),
        backend
          .from("worker_runs")
          .select(
            "id, trigger_source, jobs_run, feeds_scanned, posts_queued, links_checked, broken_links_found, irs_candidates_queued, status, summary, duration_ms, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(5),
      ]);
      if (!radarRes.error && radarRes.data) {
        setRadar(radarRes.data as FreshnessRadarData);
      }
      if (!volRes.error) {
        setVolunteers((volRes.data ?? []) as VolunteerSignupRow[]);
      }
      if (!repRes.error) {
        setContentReports((repRes.data ?? []) as ContentReportRow[]);
      }
      if (!wrkRes.error) {
        setWorkerRuns((wrkRes.data ?? []) as WorkerRunRow[]);
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function initSession() {
      try {
        const backend = getBackend();
        const { data } = await backend.auth.getSession();
        if (cancelled) return;
        const sessionUser = (data?.session?.user ?? null) as AuthenticatedUser | null;
        setUser(sessionUser);
        if (sessionUser) {
          const profRes = await backend
            .from("verifier_profiles")
            .select(
              "user_id, display_name, organization, role, assigned_states, assigned_counties, created_at"
            )
            .eq("user_id", sessionUser.id)
            .maybeSingle();
          const loadedProfile = (!profRes.error
            ? profRes.data
            : null) as VerifierProfileRow | null;
          if (!cancelled) setProfile(loadedProfile);
          const allowed =
            loadedProfile?.role === "verifier" || loadedProfile?.role === "admin";
          await loadModeratorData(allowed);
        }
      } finally {
        if (!cancelled) setCheckingAuth(false);
      }
    }
    initSession();
    return () => {
      cancelled = true;
    };
  }, [loadModeratorData]);

  async function handleSignOut() {
    const backend = getBackend();
    await backend.auth.signOut();
    setUser(null);
    setProfile(null);
    setSubmissions([]);
    setResources([]);
    setVolunteers([]);
    setContentReports([]);
    setWorkerRuns([]);
    setRadar(null);
    setEditingId(null);
    setEditDraft(null);
    setPortalMessage("Signed out.");
    setPortalError(null);
  }

  async function handleRunIngestionWorker() {
    setRunningWorker(true);
    setPortalMessage(null);
    setPortalError(null);
    try {
      const backend = getBackend();
      const { data } = await backend.auth.getSession();
      const accessToken = data?.session?.access_token;
      if (!accessToken) {
        setPortalError("Session expired. Please sign in again.");
        return;
      }

      const res = await fetch("/api/workers/ingest", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ jobs: ["feeds", "links", "irs_hud"] }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        summary?: string;
        error?: string;
      };
      if (!res.ok) {
        setPortalError(payload.error || `Worker failed (HTTP ${res.status}).`);
        return;
      }

      clearCachedBundle();
      setPortalMessage(`Worker sweep complete: ${payload.summary ?? "OK"}`);
      await loadModeratorData(isVerifier);
    } catch (err) {
      setPortalError(err instanceof Error ? err.message : "Worker execution error.");
    } finally {
      setRunningWorker(false);
    }
  }

  async function handleSyncSocialFeed(feed: SocialFeedSourceRow) {
    setSyncingFeedId(feed.id);
    setPortalMessage(null);
    setPortalError(null);
    try {
      const backend = getBackend();
      const { data } = await backend.auth.getSession();
      const accessToken = data?.session?.access_token;
      if (!accessToken) {
        setPortalError("Session expired. Please sign in again.");
        return;
      }

      const res = await fetch("/api/social/sync", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ feedId: feed.id }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setPortalError(payload.error || `Sync failed (HTTP ${res.status}).`);
        return;
      }

      setPortalMessage(payload.message || `Synced ${feed.name}.`);
      await loadModeratorData(isVerifier);
    } catch (err) {
      setPortalError(err instanceof Error ? err.message : "Social sync error.");
    } finally {
      setSyncingFeedId(null);
    }
  }

  async function handleVerifyOpenToday(resourceId: number, orgName: string) {
    setBusyId(resourceId);
    setPortalMessage(null);
    setPortalError(null);
    try {
      const backend = getBackend();
      const { error } = await backend.rpc("update_resource_moderation", {
        p_resource_id: resourceId,
        p_status: "verified",
        p_note: "Confirmed open today via Verifier Portal",
      });

      if (error) {
        setPortalError(error.message || "Update failed.");
        return;
      }

      clearCachedBundle();
      await revalidateHubCache().catch(() => {});
      setPortalMessage(`Confirmed "${orgName}" open today.`);
      await loadModeratorData(isVerifier);
    } finally {
      setBusyId(null);
    }
  }

  async function handleUpdateLiveStatus(
    res: ResourceRow,
    liveStatus: "normal" | "high_demand" | "limited_today"
  ) {
    setBusyId(res.id);
    setPortalMessage(null);
    setPortalError(null);
    try {
      const backend = getBackend();
      const { error } = await backend.rpc("update_resource_live_status", {
        p_resource_id: res.id,
        p_live_status: liveStatus,
        p_live_status_note:
          liveStatus === "limited_today"
            ? "Supplies or capacity limited today — call ahead."
            : liveStatus === "high_demand"
              ? "Higher wait times reported today."
              : null,
      });
      if (error) {
        setPortalError(error.message || "Could not update live operational status.");
        return;
      }
      clearCachedBundle();
      setPortalMessage(
        `Updated live status for "${res.org_name}" to ${liveStatus.replace(/_/g, " ")}.`
      );
      await loadModeratorData(isVerifier);
    } finally {
      setBusyId(null);
    }
  }

  async function handleTogglePause(res: ResourceRow) {
    setBusyId(res.id);
    setPortalMessage(null);
    setPortalError(null);
    const nextStatus = res.status === "paused" ? "verified" : "paused";
    try {
      const backend = getBackend();
      const { error } = await backend.rpc("update_resource_moderation", {
        p_resource_id: res.id,
        p_status: nextStatus,
        p_note:
          nextStatus === "paused"
            ? "Paused temporarily via Verifier Portal"
            : "Restored to live directory via Verifier Portal",
      });

      if (error) {
        setPortalError(error.message || "Could not update listing status.");
        return;
      }

      clearCachedBundle();
      await revalidateHubCache().catch(() => {});
      setPortalMessage(
        nextStatus === "paused"
          ? `Paused "${res.org_name}" — hidden from public directory immediately.`
          : `Restored "${res.org_name}" to the live directory.`
      );
      await loadModeratorData(isVerifier);
    } finally {
      setBusyId(null);
    }
  }

  function startEditing(res: ResourceRow) {
    setEditingId(res.id);
    setEditDraft({
      hours_summary: res.hours_summary,
      phone: res.phone ?? "",
      address: res.address,
      is_confidential_location: Boolean(res.is_confidential_location),
      note: "",
    });
  }

  async function handleSaveEdit(res: ResourceRow) {
    if (!editDraft) return;
    setBusyId(res.id);
    setPortalMessage(null);
    setPortalError(null);
    try {
      const backend = getBackend();
      const { error } = await backend.rpc("update_resource_moderation", {
        p_resource_id: res.id,
        p_hours_summary: editDraft.hours_summary,
        p_phone: editDraft.phone,
        p_address: editDraft.address,
        p_is_confidential: editDraft.is_confidential_location,
        p_note: editDraft.note || "Updated listing details via Verifier Portal",
      });

      if (error) {
        setPortalError(error.message || "Could not save edits.");
        return;
      }

      clearCachedBundle();
      await revalidateHubCache().catch(() => {});
      setEditingId(null);
      setEditDraft(null);
      setPortalMessage(`Saved live edits for "${res.org_name}".`);
      await loadModeratorData(isVerifier);
    } finally {
      setBusyId(null);
    }
  }

  function getSafetyState(subId: number): SafetyCheckState {
    return (
      safetyChecks[subId] ?? {
        phoneVerified: false,
        sourceVerified: false,
        isConfidential: false,
      }
    );
  }

  function updateSafetyState(subId: number, patch: Partial<SafetyCheckState>) {
    setSafetyChecks((prev) => ({
      ...prev,
      [subId]: {
        ...(prev[subId] ?? {
          phoneVerified: false,
          sourceVerified: false,
          isConfidential: false,
        }),
        ...patch,
      },
    }));
  }

  async function handleApproveAndPublish(sub: IngestionSubmissionRow) {
    if (!user) return;
    const isSensitive = sub.category === "housing" || sub.category === "addiction";
    const checks = getSafetyState(sub.id);
    const confirmed = !isSensitive || (checks.phoneVerified && checks.sourceVerified);

    if (!confirmed) {
      setPortalError(
        "Confirm both safety checks before publishing a housing or addiction listing."
      );
      return;
    }

    setBusyId(sub.id);
    setPortalMessage(null);
    setPortalError(null);

    try {
      const backend = getBackend();
      const [lat, lng] =
        CITY_DEFAULT_COORDS[sub.city.trim().toLowerCase()] ?? [42.3314, -83.0458];

      const { error } = await backend.rpc("approve_submission", {
        p_submission_id: sub.id,
        p_lat: checks.isConfidential ? null : lat,
        p_lng: checks.isConfidential ? null : lng,
        p_is_confidential: checks.isConfidential,
        p_safety_checks_confirmed: confirmed,
      });

      if (error) {
        setPortalError(error.message || "Could not publish submission.");
        return;
      }

      clearCachedBundle();
      await revalidateHubCache().catch(() => {});
      setPortalMessage(`Published "${sub.org_name}" to the live directory.`);
      await loadModeratorData(isVerifier);
    } finally {
      setBusyId(null);
    }
  }

  async function handleUpdateVolunteerStatus(
    volId: number,
    nextStatus: "contacted" | "active"
  ) {
    setBusyId(volId);
    setPortalMessage(null);
    setPortalError(null);
    try {
      const backend = getBackend();
      const { error } = await backend
        .from("volunteer_signups")
        .update({ status: nextStatus })
        .eq("id", volId);
      if (error) {
        setPortalError(error.message || "Could not update volunteer status.");
        return;
      }
      setPortalMessage(`Updated volunteer status to ${nextStatus}.`);
      await loadModeratorData(isVerifier);
    } finally {
      setBusyId(null);
    }
  }

  async function handleResolveReport(report: ContentReportRow, action: "dismiss" | "pause") {
    setBusyId(report.id);
    setPortalMessage(null);
    setPortalError(null);
    try {
      const backend = getBackend();
      const { error } = await backend.rpc("resolve_content_report", {
        p_report_id: report.id,
        p_action: action,
        p_note:
          action === "dismiss"
            ? "Report reviewed & dismissed — listing confirmed accurate"
            : "Listing paused following auto-moderated content report",
      });
      if (error) {
        setPortalError(error.message || "Could not resolve report.");
        return;
      }
      clearCachedBundle();
      await revalidateHubCache().catch(() => {});
      setPortalMessage(
        action === "dismiss"
          ? "Report dismissed and listing confirmed live."
          : "Listing paused and report resolved."
      );
      await loadModeratorData(isVerifier);
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(sub: IngestionSubmissionRow) {
    setBusyId(sub.id);
    setPortalMessage(null);
    setPortalError(null);
    try {
      const backend = getBackend();
      const { error } = await backend
        .from("ingestion_submissions")
        .update({ moderation_status: "rejected" })
        .eq("id", sub.id);

      if (error) {
        setPortalError(error.message || "Could not reject submission.");
        return;
      }

      setPortalMessage(`Marked "${sub.org_name}" as not approved.`);
      await loadModeratorData(isVerifier);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AppShell>
      <div className={user ? "mx-auto max-w-5xl" : "mx-auto max-w-md"}>
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              Verifier portal
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Review submitted flyers, edit or pause live listings, and confirm active hours.
            </p>
          </div>
          {user && (
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              Sign out
            </button>
          )}
        </header>

        {checkingAuth ? (
          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            Checking session...
          </div>
        ) : !user ? (
          <div className="mt-6">
            <AuthGateCard
              title="Sign in to review listings"
              subtitle="Approved verifiers can publish, edit, or pause listings in their assigned region. Contributors can check their submitted posts."
              onAuthenticated={async (authUser, prof) => {
                setUser(authUser);
                setProfile(prof);
                const allowed = prof?.role === "verifier" || prof?.role === "admin";
                await loadModeratorData(allowed);
              }}
            />
          </div>
        ) : (
          <div className="mt-6 space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700">
              <div>
                Signed in as{" "}
                <strong className="font-semibold text-slate-950">
                  {profile?.display_name ?? user.name ?? user.email}
                </strong>{" "}
                ({user.email})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-500">
                  Region scope:{" "}
                  <strong className="font-medium text-slate-800">
                    {formatScopeLabel(profile)}
                  </strong>
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-800 capitalize">
                  {profile?.role ?? "contributor"}
                </span>
              </div>
            </div>

            {!isVerifier && (
              <p className="text-xs text-slate-600">
                Your account has contributor access. You can submit listings on{" "}
                <Link href="/submit" className="font-medium text-[#0b5d56] hover:underline">
                  Post
                </Link>{" "}
                and track your submissions below. Verifier access is granted by an
                administrator.
              </p>
            )}

            {portalError && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
              >
                {portalError}
              </div>
            )}

            {portalMessage && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900"
              >
                {portalMessage}
              </div>
            )}

            {/* Freshness Radar */}
            {isVerifier && radar && (
              <section aria-labelledby="radar-heading" className="space-y-3">
                <h2 id="radar-heading" className="text-sm font-semibold text-slate-900">
                  Freshness radar
                </h2>
                <dl className="grid divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  <div className="p-4">
                    <dt className="text-xs font-medium text-slate-600">Resident flags</dt>
                    <dd className="mt-1 text-2xl font-semibold tabular-nums text-rose-700">
                      {radar.flagged.length}
                    </dd>
                  </div>
                  <div className="p-4">
                    <dt className="text-xs font-medium text-slate-600">Older than 30 days</dt>
                    <dd className="mt-1 text-2xl font-semibold tabular-nums text-amber-800">
                      {radar.stale.length}
                    </dd>
                  </div>
                  <div className="p-4">
                    <dt className="text-xs font-medium text-slate-600">Active pop-ups</dt>
                    <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-950">
                      {radar.upcoming_events.length}
                    </dd>
                  </div>
                  <div className="p-4">
                    <dt className="text-xs font-medium text-slate-600">Paused listings</dt>
                    <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-700">
                      {pausedCount}
                    </dd>
                  </div>
                </dl>

                {radar.flagged.length > 0 && (
                  <ul
                    role="list"
                    className="divide-y divide-rose-100 overflow-hidden rounded-xl border border-rose-200 bg-white"
                  >
                    {radar.flagged.map((f) => (
                      <li
                        key={f.resource_id}
                        className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-xs"
                      >
                        <div>
                          <strong className="font-semibold text-slate-950">
                            {f.org_name}
                          </strong>{" "}
                          <span className="text-slate-600">
                            ({f.city}) — {f.flag_count} report{f.flag_count === 1 ? "" : "s"}
                          </span>
                          {f.latest_note && (
                            <span className="text-slate-600">: {f.latest_note}</span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={busyId === f.resource_id}
                          onClick={() => handleVerifyOpenToday(f.resource_id, f.org_name)}
                          className="inline-flex min-h-9 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white hover:bg-[#084742] disabled:opacity-50"
                        >
                          Confirm open &amp; clear flag
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Auto-Moderation Content Reports Queue */}
            {isVerifier && contentReports.length > 0 && (
              <section aria-labelledby="reports-heading" className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 id="reports-heading" className="text-sm font-semibold text-slate-900">
                    Auto-moderated content reports ({contentReports.length} open)
                  </h2>
                  <span className="text-xs text-slate-500">Sorted by engine risk score</span>
                </div>

                <ul
                  role="list"
                  className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  {contentReports.map((rep) => {
                    const target = resources.find((r) => r.id === rep.resource_id);
                    const inScope = target
                      ? canModerateLocally(profile, target.state, target.county)
                      : true;

                    return (
                      <li key={rep.id} className="p-4">
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-semibold text-slate-950">
                                {target?.org_name ?? `Resource #${rep.resource_id}`}
                              </h3>
                              <span
                                className={
                                  rep.engine_verdict === "auto_paused"
                                    ? "rounded-md bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-900"
                                    : rep.engine_verdict === "escalate_priority"
                                      ? "rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900"
                                      : "rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                                }
                              >
                                {formatEngineVerdict(rep.engine_verdict)}
                              </span>
                              <span className="text-xs tabular-nums text-slate-500">
                                Risk {rep.engine_risk_score}/100
                              </span>
                            </div>

                            <p className="mt-1 text-xs font-medium text-slate-800">
                              Reason: {formatReportReason(rep.reason)}
                              {rep.url_check_status !== null
                                ? ` — Source URL HTTP ${rep.url_check_status}`
                                : ""}
                            </p>

                            {rep.details && (
                              <p className="mt-1 text-xs text-slate-700">{rep.details}</p>
                            )}

                            {Array.isArray(rep.engine_signals) && rep.engine_signals.length > 0 && (
                              <p className="mt-1 text-xs text-slate-500">
                                Engine signals: {rep.engine_signals.join(" · ")}
                              </p>
                            )}
                          </div>

                          {inScope ? (
                            <div className="flex shrink-0 flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={busyId === rep.id}
                                onClick={() => handleResolveReport(rep, "dismiss")}
                                className="inline-flex min-h-9 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white hover:bg-[#084742] disabled:opacity-50"
                              >
                                Dismiss &amp; keep live
                              </button>
                              <button
                                type="button"
                                disabled={busyId === rep.id}
                                onClick={() => handleResolveReport(rep, "pause")}
                                className="inline-flex min-h-9 items-center rounded-lg border border-rose-200 bg-rose-50/70 px-3 text-xs font-medium text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                              >
                                Pause listing
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-500">
                              Outside your assigned region
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {/* Moderation Queue (with Region Scoping & Sensitive-Listing Safety Checklist) */}
            <section aria-labelledby="queue-heading">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <h2 id="queue-heading" className="text-sm font-semibold text-slate-900">
                    {isVerifier ? "Review queue" : "Your submissions"}
                  </h2>
                  <span className="text-xs tabular-nums text-slate-500">
                    {pendingCount} pending
                  </span>
                </div>
                <Link
                  href="/submit"
                  className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  New submission
                </Link>
              </div>

              {submissions.length === 0 ? (
                <p className="mt-2.5 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
                  No submissions in the queue.
                </p>
              ) : (
                <ul
                  role="list"
                  className="mt-2.5 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  {submissions.map((sub) => {
                    const subState = sub.state ?? "MI";
                    const inScope = canModerateLocally(profile, subState, sub.county);
                    const isSensitive =
                      sub.category === "housing" || sub.category === "addiction";
                    const checks = getSafetyState(sub.id);
                    const canPublish =
                      inScope &&
                      (!isSensitive || (checks.phoneVerified && checks.sourceVerified));

                    return (
                      <li key={sub.id} className="p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-semibold text-slate-950">
                                {sub.org_name}
                              </h3>
                              <span
                                className={
                                  sub.moderation_status === "approved"
                                    ? "rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800"
                                    : sub.moderation_status === "rejected"
                                      ? "rounded-md bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800"
                                      : "rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900"
                                }
                              >
                                {formatModerationStatus(sub.moderation_status)}
                              </span>
                              {isSensitive && sub.moderation_status === "pending" && (
                                <span className="rounded-md bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800">
                                  Safety check required
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-500">
                              <span>
                                {sub.city}, {sub.county} ({subState})
                              </span>
                              <span>{formatSourceChannel(sub.source_channel)}</span>
                              {sub.hours_summary && <span>{sub.hours_summary}</span>}
                              {sub.is_event && (
                                <span className="text-amber-800">Pop-up event</span>
                              )}
                            </div>
                            <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                              {sub.raw_text}
                            </p>

                            {sub.auto_mod_verdict && sub.auto_mod_verdict !== "clean" && (
                              <p className="mt-1.5 text-xs font-medium text-amber-900">
                                Auto-screen ({sub.auto_mod_score ?? 0}/100):{" "}
                                {Array.isArray(sub.auto_mod_signals) &&
                                sub.auto_mod_signals.length > 0
                                  ? sub.auto_mod_signals.join("; ")
                                  : sub.auto_mod_verdict}
                              </p>
                            )}

                            {/* Safety checklist for pending housing/addiction listings + confidential toggle */}
                            {isVerifier && sub.moderation_status === "pending" && inScope && (
                              <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-700">
                                {isSensitive && (
                                  <>
                                    <label className="flex cursor-pointer items-center gap-2">
                                      <input
                                        type="checkbox"
                                        checked={checks.phoneVerified}
                                        onChange={(e) =>
                                          updateSafetyState(sub.id, {
                                            phoneVerified: e.target.checked,
                                          })
                                        }
                                        className="h-3.5 w-3.5 rounded"
                                      />
                                      <span>
                                        Confirmed hotline/phone number and free access
                                      </span>
                                    </label>
                                    <label className="flex cursor-pointer items-center gap-2">
                                      <input
                                        type="checkbox"
                                        checked={checks.sourceVerified}
                                        onChange={(e) =>
                                          updateSafetyState(sub.id, {
                                            sourceVerified: e.target.checked,
                                          })
                                        }
                                        className="h-3.5 w-3.5 rounded"
                                      />
                                      <span>
                                        Verified official .org / .gov organization source
                                      </span>
                                    </label>
                                  </>
                                )}
                                <label className="flex cursor-pointer items-center gap-2 text-slate-600">
                                  <input
                                    type="checkbox"
                                    checked={checks.isConfidential}
                                    onChange={(e) =>
                                      updateSafetyState(sub.id, {
                                        isConfidential: e.target.checked,
                                      })
                                    }
                                    className="h-3.5 w-3.5 rounded"
                                  />
                                  <span>
                                    Confidential location (hides public address &amp; map pin —
                                    required for DV shelters)
                                  </span>
                                </label>
                              </div>
                            )}
                          </div>

                          {isVerifier && sub.moderation_status === "pending" && (
                            <div className="flex shrink-0 flex-col items-end gap-2">
                              {!inScope ? (
                                <span className="text-xs text-slate-500">
                                  Outside your assigned region
                                </span>
                              ) : (
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    disabled={busyId === sub.id || !canPublish}
                                    onClick={() => handleApproveAndPublish(sub)}
                                    className="inline-flex min-h-9 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white hover:bg-[#084742] disabled:opacity-50"
                                  >
                                    Approve &amp; publish
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === sub.id}
                                    onClick={() => handleReject(sub)}
                                    className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Connected Social & Civic Feeds + Autonomous Worker Sweep */}
            <section aria-labelledby="social-feeds-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="social-feeds-heading"
                  className="text-sm font-semibold text-slate-900"
                >
                  Connected social and civic feeds ({socialFeeds.length})
                </h2>
                <div className="flex items-center gap-3">
                  {isVerifier && (
                    <button
                      type="button"
                      disabled={runningWorker}
                      onClick={handleRunIngestionWorker}
                      className="inline-flex min-h-9 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white hover:bg-[#084742] disabled:opacity-50"
                    >
                      {runningWorker ? "Running worker..." : "Run worker sweep"}
                    </button>
                  )}
                  <Link
                    href="/sources"
                    className="text-xs font-medium text-[#0b5d56] hover:underline"
                  >
                    Public sources page
                  </Link>
                </div>
              </div>

              {workerRuns.length > 0 && (
                <div className="mt-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700">
                  <span className="font-semibold text-slate-950">Latest worker sweep:</span>{" "}
                  {workerRuns[0].summary}{" "}
                  <span className="text-slate-500">
                    ({formatShortDate(workerRuns[0].created_at)}, {workerRuns[0].duration_ms}ms)
                  </span>
                </div>
              )}

              <ul
                role="list"
                className="mt-2.5 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                {socialFeeds.map((feed) => (
                  <li
                    key={feed.id}
                    className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <h3 className="text-sm font-semibold text-slate-950">{feed.name}</h3>
                        <span className="text-xs text-slate-500">
                          {formatPlatformLabel(feed.platform)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {cleanPublicFeedDescription(feed.description)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Status: {formatSyncStatus(feed.last_sync_status)}
                        {feed.last_synced_at
                          ? ` — last synced ${formatShortDate(feed.last_synced_at)}`
                          : ""}
                      </p>
                    </div>
                    {isVerifier &&
                      (feed.platform === "bluesky" ||
                        feed.platform === "rss" ||
                        feed.platform === "meta_graph") && (
                        <button
                          type="button"
                          disabled={syncingFeedId === feed.id}
                          onClick={() => handleSyncSocialFeed(feed)}
                          className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                        >
                          {syncingFeedId === feed.id ? "Syncing..." : "Sync feed"}
                        </button>
                      )}
                  </li>
                ))}
              </ul>
            </section>

            {/* Volunteer & Translator Sign-Ups */}
            {isVerifier && (
              <section aria-labelledby="volunteers-heading">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 id="volunteers-heading" className="text-sm font-semibold text-slate-900">
                    Volunteer &amp; translator sign-ups ({volunteers.length})
                  </h2>
                  <Link
                    href="/volunteer"
                    className="text-xs font-medium text-[#0b5d56] hover:underline"
                  >
                    Public volunteer form
                  </Link>
                </div>

                {volunteers.length === 0 ? (
                  <p className="mt-2.5 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
                    No volunteer sign-ups yet.
                  </p>
                ) : (
                  <ul
                    role="list"
                    className="mt-2.5 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    {volunteers.map((v) => (
                      <li
                        key={v.id}
                        className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-slate-950">
                              {v.full_name}
                            </h3>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 capitalize">
                              {v.status}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {v.email}
                            {v.phone ? ` — ${v.phone}` : ""}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-500">
                            <span>Roles: {v.roles.join(", ").replace(/_/g, " ")}</span>
                            <span>Languages: {v.languages.join(", ").toUpperCase()}</span>
                            <span>Counties: {v.counties.join(", ")}</span>
                            {v.cities && <span>Cities: {v.cities}</span>}
                          </div>
                          {v.notes && (
                            <p className="mt-1 text-xs text-slate-700">{v.notes}</p>
                          )}
                        </div>

                        <div className="flex shrink-0 gap-2">
                          {v.status === "new" && (
                            <button
                              type="button"
                              disabled={busyId === v.id}
                              onClick={() => handleUpdateVolunteerStatus(v.id, "contacted")}
                              className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                            >
                              Mark contacted
                            </button>
                          )}
                          {v.status !== "active" && (
                            <button
                              type="button"
                              disabled={busyId === v.id}
                              onClick={() => handleUpdateVolunteerStatus(v.id, "active")}
                              className="inline-flex min-h-9 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white hover:bg-[#084742] disabled:opacity-50"
                            >
                              Mark active
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Live Directory Moderation: Quick Search + Inline Edit + Instant Pause/Restore */}
            <section aria-labelledby="freshness-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="freshness-heading" className="text-sm font-semibold text-slate-900">
                  Live directory ({filteredDirectory.length})
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={dirSearch}
                    onChange={(e) => setDirSearch(e.target.value)}
                    placeholder="Filter by org, city, county..."
                    aria-label="Filter directory listings"
                    className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs"
                  />
                  <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
                    <button
                      type="button"
                      aria-pressed={dirStatusFilter === "all"}
                      onClick={() => setDirStatusFilter("all")}
                      className={
                        dirStatusFilter === "all"
                          ? "min-h-8 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white"
                          : "min-h-8 rounded-md px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      }
                    >
                      All
                    </button>
                    <button
                      type="button"
                      aria-pressed={dirStatusFilter === "paused"}
                      onClick={() => setDirStatusFilter("paused")}
                      className={
                        dirStatusFilter === "paused"
                          ? "min-h-8 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white"
                          : "min-h-8 rounded-md px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      }
                    >
                      Paused ({pausedCount})
                    </button>
                  </div>
                </div>
              </div>

              <ul
                role="list"
                className="mt-2.5 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                {filteredDirectory.map((res) => {
                  const inScope = canModerateLocally(profile, res.state, res.county);
                  const isEditing = editingId === res.id && editDraft !== null;
                  const isPaused = res.status === "paused";

                  return (
                    <li key={res.id} className="p-3.5">
                      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-medium text-slate-950">
                              {res.org_name}
                            </h3>
                            {isPaused && (
                              <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                                Paused
                              </span>
                            )}
                            {res.is_confidential_location && (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                                Confidential
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            {res.city}, {res.county} ({res.state}) — verified{" "}
                            {formatShortDate(res.last_verified_at)}
                          </p>
                        </div>

                        {isVerifier && inScope && (
                          <div className="flex shrink-0 flex-wrap gap-1.5">
                            {!isPaused && (
                              <>
                                <button
                                  type="button"
                                  disabled={busyId === res.id}
                                  onClick={() => handleVerifyOpenToday(res.id, res.org_name)}
                                  className="inline-flex min-h-8 items-center rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                                >
                                  Confirm open
                                </button>
                                <select
                                  aria-label={`Live operational status for ${res.org_name}`}
                                  disabled={busyId === res.id}
                                  value={res.live_status ?? "normal"}
                                  onChange={(e) =>
                                    handleUpdateLiveStatus(
                                      res,
                                      e.target.value as "normal" | "high_demand" | "limited_today"
                                    )
                                  }
                                  className="min-h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 disabled:opacity-50"
                                >
                                  <option value="normal">Status: Normal</option>
                                  <option value="high_demand">Status: High demand</option>
                                  <option value="limited_today">Status: Limited today</option>
                                </select>
                              </>
                            )}
                            <button
                              type="button"
                              disabled={busyId === res.id}
                              onClick={() =>
                                isEditing ? setEditingId(null) : startEditing(res)
                              }
                              className="inline-flex min-h-8 items-center rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                            >
                              {isEditing ? "Cancel" : "Edit"}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === res.id}
                              onClick={() => handleTogglePause(res)}
                              className={
                                isPaused
                                  ? "inline-flex min-h-8 items-center rounded-lg bg-[#0b5d56] px-2.5 text-xs font-medium text-white hover:bg-[#084742] disabled:opacity-50"
                                  : "inline-flex min-h-8 items-center rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 text-xs font-medium text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                              }
                            >
                              {isPaused ? "Restore live" : "Pause"}
                            </button>
                          </div>
                        )}
                      </div>

                      {isEditing && editDraft && (
                        <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 text-xs">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label className="block font-medium text-slate-700">
                                Hours / Schedule
                              </label>
                              <input
                                type="text"
                                value={editDraft.hours_summary}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, hours_summary: e.target.value })
                                }
                                className="mt-1 block min-h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700">
                                Phone
                              </label>
                              <input
                                type="tel"
                                value={editDraft.phone}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, phone: e.target.value })
                                }
                                className="mt-1 block min-h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                              />
                            </div>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label className="block font-medium text-slate-700">
                                Address
                              </label>
                              <input
                                type="text"
                                value={editDraft.address}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, address: e.target.value })
                                }
                                className="mt-1 block min-h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block font-medium text-slate-700">
                                Audit note (optional)
                              </label>
                              <input
                                type="text"
                                value={editDraft.note}
                                onChange={(e) =>
                                  setEditDraft({ ...editDraft, note: e.target.value })
                                }
                                placeholder="e.g., Updated winter hours from website"
                                className="mt-1 block min-h-9 w-full rounded-lg border border-slate-300 px-2.5 text-xs"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700">
                              <input
                                type="checkbox"
                                checked={editDraft.is_confidential_location}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    is_confidential_location: e.target.checked,
                                  })
                                }
                                className="h-3.5 w-3.5 rounded"
                              />
                              <span>Confidential location (suppress address &amp; map pin)</span>
                            </label>

                            <button
                              type="button"
                              disabled={busyId === res.id}
                              onClick={() => handleSaveEdit(res)}
                              className="inline-flex min-h-9 items-center rounded-lg bg-[#0b5d56] px-4 text-xs font-medium text-white hover:bg-[#084742] disabled:opacity-50"
                            >
                              Save live changes
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
