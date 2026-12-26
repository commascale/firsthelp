"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  getBackend,
  type FreshnessRadarData,
  type IngestionSubmissionRow,
  type ResourceRow,
  type SocialFeedSourceRow,
  type VerifierProfileRow,
  type VolunteerSignupRow,
} from "@/lib/backend";
import { clearCachedBundle } from "@/lib/hubData";
import {
  cleanPublicFeedDescription,
  formatDetroitDate,
  formatModerationStatus,
  formatPlatformLabel,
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

export default function VerifyPortalPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [profile, setProfile] = useState<VerifierProfileRow | null>(null);

  const [submissions, setSubmissions] = useState<IngestionSubmissionRow[]>([]);
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [socialFeeds, setSocialFeeds] = useState<SocialFeedSourceRow[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerSignupRow[]>([]);
  const [radar, setRadar] = useState<FreshnessRadarData | null>(null);

  const [portalMessage, setPortalMessage] = useState<string | null>(null);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [syncingFeedId, setSyncingFeedId] = useState<number | null>(null);

  const isVerifier = profile?.role === "verifier" || profile?.role === "admin";
  const pendingCount = submissions.filter((s) => s.moderation_status === "pending").length;

  const loadModeratorData = useCallback(async (verifierAllowed: boolean) => {
    setPortalError(null);
    const backend = getBackend();
    const [subRes, resRes, feedRes] = await Promise.all([
      backend
        .from("ingestion_submissions")
        .select(
          "id, submitted_by, input_type, source_channel, org_name, category, city, county, address, phone, hours_summary, is_free, no_id_required, walk_in, is_event, event_starts_at, event_ends_at, languages_spoken, raw_text, source_url, moderation_status, published_resource_id, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(30),
      backend
        .from("resources")
        .select(
          "id, slug, org_name, category, address, city, county, state, lat, lng, is_confidential_location, phone, website_url, source_url, source_type, hours_summary, is_free, no_id_required, walk_in, is_event, event_starts_at, event_ends_at, languages_spoken, status, last_verified_at"
        )
        .order("last_verified_at", { ascending: false })
        .limit(65),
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
      const [radarRes, volRes] = await Promise.all([
        backend.rpc("get_verifier_freshness_radar"),
        backend
          .from("volunteer_signups")
          .select(
            "id, user_id, full_name, email, phone, roles, languages, counties, cities, availability, resource_id, notes, status, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(30),
      ]);
      if (!radarRes.error && radarRes.data) {
        setRadar(radarRes.data as FreshnessRadarData);
      }
      if (!volRes.error) {
        setVolunteers((volRes.data ?? []) as VolunteerSignupRow[]);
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
            .select("user_id, display_name, organization, role, created_at")
            .eq("user_id", sessionUser.id)
            .maybeSingle();
          const loadedProfile = (!profRes.error ? profRes.data : null) as VerifierProfileRow | null;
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
    setRadar(null);
    setPortalMessage("Signed out.");
    setPortalError(null);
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
      const nowIso = new Date().toISOString();

      const [logRes, updRes] = await Promise.all([
        backend.from("verification_logs").insert({
          resource_id: resourceId,
          action: "verified_open",
          note: "Confirmed open today via Verifier Portal",
        }),
        backend
          .from("resources")
          .update({ last_verified_at: nowIso, status: "verified" })
          .eq("id", resourceId),
      ]);

      if (logRes.error || updRes.error) {
        setPortalError(
          logRes.error?.message || updRes.error?.message || "Update failed."
        );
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

  async function handleApproveAndPublish(sub: IngestionSubmissionRow) {
    if (!user) return;
    setBusyId(sub.id);
    setPortalMessage(null);
    setPortalError(null);

    try {
      const backend = getBackend();
      const [lat, lng] =
        CITY_DEFAULT_COORDS[sub.city.trim().toLowerCase()] ?? [42.3314, -83.0458];

      const { error } = await backend.rpc("approve_submission", {
        p_submission_id: sub.id,
        p_lat: lat,
        p_lng: lng,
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
              Review submitted flyers, sync connected feeds, and confirm active hours.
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
              subtitle="Approved verifiers can publish listings and sync feeds. Contributors can check their submitted posts."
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
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700">
              <div>
                Signed in as{" "}
                <strong className="font-semibold text-slate-950">
                  {profile?.display_name ?? user.name ?? user.email}
                </strong>{" "}
                ({user.email})
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-800 capitalize">
                {profile?.role ?? "contributor"}
              </span>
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

            {/* Freshness Radar (Verifiers Only — single border strip, zero nested cards) */}
            {isVerifier && radar && (
              <section aria-labelledby="radar-heading" className="space-y-3">
                <h2 id="radar-heading" className="text-sm font-semibold text-slate-900">
                  Freshness radar
                </h2>
                <dl className="grid divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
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
                    <dt className="text-xs font-medium text-slate-600">Active pop-up events</dt>
                    <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-950">
                      {radar.upcoming_events.length}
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
                          Confirm open & clear flag
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Connected Social & Civic Feeds */}
            <section aria-labelledby="social-feeds-heading">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2
                  id="social-feeds-heading"
                  className="text-sm font-semibold text-slate-900"
                >
                  Connected social and civic feeds ({socialFeeds.length})
                </h2>
                <Link
                  href="/sources"
                  className="text-xs font-medium text-[#0b5d56] hover:underline"
                >
                  Public sources page
                </Link>
              </div>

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
                          ? ` — last synced ${formatDetroitDate(feed.last_synced_at)}`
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

            {/* Moderation Queue */}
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
                  {submissions.map((sub) => (
                    <li key={sub.id} className="p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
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
                          </div>
                          <div className="mt-1 flex flex-wrap gap-3 text-xs text-slate-500">
                            <span>{sub.city}, {sub.county}</span>
                            <span>{formatSourceChannel(sub.source_channel)}</span>
                            {sub.hours_summary && <span>{sub.hours_summary}</span>}
                            {sub.is_event && <span className="text-amber-800">Pop-up event</span>}
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                            {sub.raw_text}
                          </p>
                        </div>

                        {isVerifier && sub.moderation_status === "pending" && (
                          <div className="flex shrink-0 gap-2">
                            <button
                              type="button"
                              disabled={busyId === sub.id}
                              onClick={() => handleApproveAndPublish(sub)}
                              className="inline-flex min-h-9 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white hover:bg-[#084742] disabled:opacity-50"
                            >
                              Approve & publish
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
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Volunteer & Translator Sign-Ups (Verifiers Only) */}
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

            {/* Directory Freshness List */}
            <section aria-labelledby="freshness-heading">
              <h2 id="freshness-heading" className="text-sm font-semibold text-slate-900">
                Verified directory ({resources.length})
              </h2>
              <ul
                role="list"
                className="mt-2.5 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                {resources.map((res) => (
                  <li
                    key={res.id}
                    className="flex flex-col justify-between gap-2 p-3.5 sm:flex-row sm:items-center"
                  >
                    <div>
                      <h3 className="text-sm font-medium text-slate-950">{res.org_name}</h3>
                      <p className="text-xs text-slate-500">
                        {res.city} — verified {formatDetroitDate(res.last_verified_at)}
                      </p>
                    </div>
                    {isVerifier && (
                      <button
                        type="button"
                        disabled={busyId === res.id}
                        onClick={() => handleVerifyOpenToday(res.id, res.org_name)}
                        className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                      >
                        Confirm open today
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
