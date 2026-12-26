"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  getBackend,
  type IngestionSubmissionRow,
  type ResourceRow,
  type VerifierProfileRow,
} from "@/lib/backend";
import { clearCachedBundle } from "@/lib/hubData";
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

function formatDateDetroit(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "America/Detroit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export default function VerifyPortalPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [profile, setProfile] = useState<VerifierProfileRow | null>(null);

  const [submissions, setSubmissions] = useState<IngestionSubmissionRow[]>([]);
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [portalMessage, setPortalMessage] = useState<string | null>(null);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const isVerifier = profile?.role === "verifier" || profile?.role === "admin";
  const pendingCount = submissions.filter((s) => s.moderation_status === "pending").length;

  const loadModeratorData = useCallback(async () => {
    setPortalError(null);
    const backend = getBackend();
    const [subRes, resRes] = await Promise.all([
      backend
        .from("ingestion_submissions")
        .select(
          "id, submitted_by, input_type, org_name, category, city, county, address, phone, hours_summary, is_free, no_id_required, walk_in, languages_spoken, raw_text, source_url, moderation_status, published_resource_id, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(30),
      backend
        .from("resources")
        .select(
          "id, slug, org_name, category, address, city, county, state, lat, lng, is_confidential_location, phone, website_url, source_url, source_type, hours_summary, is_free, no_id_required, walk_in, languages_spoken, status, last_verified_at"
        )
        .order("last_verified_at", { ascending: false })
        .limit(60),
    ]);

    if (subRes.error) {
      setPortalError(subRes.error.message || "Could not load submissions queue.");
    } else {
      setSubmissions((subRes.data ?? []) as IngestionSubmissionRow[]);
    }

    if (resRes.error) {
      setPortalError(resRes.error.message || "Could not load directory resources.");
    } else {
      setResources((resRes.data ?? []) as ResourceRow[]);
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
          if (!cancelled && !profRes.error) {
            setProfile((profRes.data ?? null) as VerifierProfileRow | null);
          }
          await loadModeratorData();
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
    setPortalMessage("Signed out.");
    setPortalError(null);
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
      setPortalMessage(`Confirmed "${orgName}" open today — audit log recorded and cache refreshed.`);
      await loadModeratorData();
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

      // Atomic server-side transaction via SECURITY INVOKER RPC
      const { error } = await backend.rpc("approve_submission", {
        p_submission_id: sub.id,
        p_lat: lat,
        p_lng: lng,
      });

      if (error) {
        setPortalError(error.message || "Could not approve and publish submission.");
        return;
      }

      clearCachedBundle();
      await revalidateHubCache().catch(() => {});
      setPortalMessage(
        `Approved & published "${sub.org_name}" atomically — live now on the directory, map, and Universal Search!`
      );
      await loadModeratorData();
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

      setPortalMessage(`Submission "${sub.org_name}" rejected.`);
      await loadModeratorData();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-950 sm:text-3xl">
              Community & Nonprofit Verifier Portal
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Least-privilege Better Auth + PostgreSQL RLS ensures new accounts start as
              contributors and only administrator-promoted verifiers can publish to the live
              directory.
            </p>
          </div>
          {user && (
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              Sign Out
            </button>
          )}
        </div>

        {checkingAuth ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
            Checking verifier session...
          </div>
        ) : !user ? (
          <div className="mt-6">
            <AuthGateCard
              title="Sign in to Verifier Portal"
              subtitle="Contributors can inspect their own pending submissions; administrator-approved nonprofit verifiers can atomically publish listings and confirm daily hours."
              onAuthenticated={async (authUser, prof) => {
                setUser(authUser);
                setProfile(prof);
                await loadModeratorData();
              }}
            />
          </div>
        ) : (
          <div className="mt-6 space-y-7">
            <div className="rounded-2xl border border-teal-200 bg-teal-50/80 px-4 py-3 text-xs text-teal-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  Signed in as{" "}
                  <strong>{profile?.display_name ?? user.name ?? user.email}</strong> (
                  {user.email}) · Role:{" "}
                  <span className="rounded-full bg-teal-200/80 px-2 py-0.5 font-bold uppercase">
                    {profile?.role ?? "contributor"}
                  </span>
                </div>
              </div>
              {!isVerifier && (
                <p className="mt-2 text-xs text-teal-900">
                  Your account has <strong>contributor</strong> privileges (you can post on{" "}
                  <Link href="/submit" className="font-bold underline">
                    /submit
                  </Link>{" "}
                  and view your own submissions below). To prevent self-escalation,{" "}
                  <strong>verifier</strong> approval privileges are granted exclusively by an
                  administrator in PostgreSQL.
                </p>
              )}
            </div>

            {portalError && (
              <div
                role="alert"
                className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-950"
              >
                {portalError}
              </div>
            )}

            {portalMessage && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-950"
              >
                {portalMessage}
              </div>
            )}

            <section aria-labelledby="queue-heading">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 id="queue-heading" className="text-lg font-extrabold text-slate-950">
                    {isVerifier ? "Community Flyer & Link Queue" : "Your Submitted Queue"}
                  </h2>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-950">
                    {pendingCount} pending
                  </span>
                </div>
                <Link
                  href="/submit"
                  className="inline-flex min-h-10 items-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                >
                  + New Post
                </Link>
              </div>

              {submissions.length === 0 ? (
                <p className="mt-2.5 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
                  No submissions visible yet. Try posting a flyer on{" "}
                  <Link href="/submit" className="font-bold text-[#0b5d56] underline">
                    Post a Flyer
                  </Link>
                  .
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {submissions.map((sub) => (
                    <article
                      key={sub.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-slate-950">
                              {sub.org_name}
                            </h3>
                            <span
                              className={
                                sub.moderation_status === "approved"
                                  ? "rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-900 uppercase"
                                  : sub.moderation_status === "rejected"
                                    ? "rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-900 uppercase"
                                    : "rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-950 uppercase"
                              }
                            >
                              {sub.moderation_status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">
                            {sub.city} · {sub.county} · {sub.category}
                            {sub.hours_summary ? ` · ${sub.hours_summary}` : ""}
                          </p>
                          <p className="mt-2 text-xs leading-relaxed text-slate-700">
                            {sub.raw_text}
                          </p>
                        </div>

                        {isVerifier && sub.moderation_status === "pending" && (
                          <div className="flex shrink-0 gap-2">
                            <button
                              type="button"
                              disabled={busyId === sub.id}
                              onClick={() => handleApproveAndPublish(sub)}
                              className="inline-flex min-h-11 items-center rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                            >
                              Approve & Publish Live
                            </button>
                            <button
                              type="button"
                              disabled={busyId === sub.id}
                              onClick={() => handleReject(sub)}
                              className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section aria-labelledby="freshness-heading">
              <h2 id="freshness-heading" className="text-lg font-extrabold text-slate-950">
                Live Directory Freshness ({resources.length})
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {resources.map((res) => (
                  <article
                    key={res.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-slate-950">{res.org_name}</h3>
                      <p className="text-xs text-slate-600">
                        {res.city} · Last verified: {formatDateDetroit(res.last_verified_at)}
                      </p>
                    </div>
                    {isVerifier && (
                      <button
                        type="button"
                        disabled={busyId === res.id}
                        onClick={() => handleVerifyOpenToday(res.id, res.org_name)}
                        className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-[#0b5d56] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#084742] disabled:opacity-60"
                      >
                        Confirm Open Today
                      </button>
                    )}
                  </article>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
