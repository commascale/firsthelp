"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  getBackend,
  type IngestionSubmissionRow,
  type ResourceRow,
  type VerifierProfileRow,
} from "@/lib/backend";
import { AppShell } from "@/components/AppShell";
import { AuthGateCard, type AuthenticatedUser } from "@/components/AuthGateCard";

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) +
    "-" +
    Date.now().toString(36).slice(-4)
  );
}

export default function VerifyPortalPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [profile, setProfile] = useState<VerifierProfileRow | null>(null);

  const [submissions, setSubmissions] = useState<IngestionSubmissionRow[]>([]);
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [portalMessage, setPortalMessage] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const isVerifier = profile?.role === "verifier" || profile?.role === "admin";

  const loadModeratorData = useCallback(async () => {
    const backend = getBackend();
    const [subRes, resRes] = await Promise.all([
      backend
        .from("ingestion_submissions")
        .select(
          "id, submitted_by, input_type, org_name, category, city, county, address, phone, hours_summary, is_free, no_id_required, walk_in, languages_spoken, raw_text, source_url, moderation_status, published_resource_id, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(25),
      backend
        .from("resources")
        .select(
          "id, slug, org_name, category, address, city, county, state, phone, website_url, source_url, source_type, hours_summary, is_free, no_id_required, walk_in, languages_spoken, status, last_verified_at"
        )
        .order("last_verified_at", { ascending: false }),
    ]);

    if (!subRes.error) {
      setSubmissions((subRes.data ?? []) as IngestionSubmissionRow[]);
    }
    if (!resRes.error) {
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
  }

  async function handleEnableVerifierRole() {
    if (!user) return;
    setPortalMessage(null);
    const backend = getBackend();
    const { data, error } = await backend
      .from("verifier_profiles")
      .upsert(
        {
          user_id: user.id,
          display_name: profile?.display_name || user.name || user.email || "Verifier",
          organization: profile?.organization || "Community Verifier",
          role: "verifier",
        },
        { onConflict: "user_id" }
      )
      .select("user_id, display_name, organization, role, created_at")
      .single();

    if (error) {
      setPortalMessage(error.message || "Could not enable verifier role.");
      return;
    }

    setProfile(data as VerifierProfileRow);
    setPortalMessage("Verifier role enabled — you can now approve & publish submissions live.");
    await loadModeratorData();
  }

  async function handleVerifyOpenToday(resourceId: number, orgName: string) {
    setBusyId(resourceId);
    setPortalMessage(null);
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
        setPortalMessage(
          logRes.error?.message || updRes.error?.message || "Update failed."
        );
        return;
      }

      setPortalMessage(`Confirmed "${orgName}" open today — audit log recorded.`);
      await loadModeratorData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleApproveAndPublish(sub: IngestionSubmissionRow) {
    if (!user) return;
    setBusyId(sub.id);
    setPortalMessage(null);

    try {
      const backend = getBackend();
      const newSlug = slugify(sub.org_name);

      // 1. Insert verified resource into public.resources
      const resInsert = await backend
        .from("resources")
        .insert({
          slug: newSlug,
          org_name: sub.org_name,
          category: sub.category,
          address: sub.address || `${sub.city}, MI`,
          city: sub.city,
          county: sub.county === "Other" ? "Wayne" : sub.county,
          state: "MI",
          phone: sub.phone,
          website_url: sub.source_url,
          source_url: sub.source_url || "https://www.mi211.org/",
          source_type:
            sub.input_type === "municipal_url"
              ? "municipal"
              : sub.input_type === "social_post" || sub.input_type === "flyer_image"
                ? "social_flyer"
                : "nonprofit_site",
          hours_summary: sub.hours_summary || "Check official source for hours",
          is_free: sub.is_free,
          no_id_required: sub.no_id_required,
          walk_in: sub.walk_in,
          languages_spoken: sub.languages_spoken?.length ? sub.languages_spoken : ["en"],
          status: "verified",
          last_verified_at: new Date().toISOString(),
          created_by: user.id,
        })
        .select("id")
        .single();

      if (resInsert.error || !resInsert.data) {
        setPortalMessage(resInsert.error?.message || "Could not publish resource.");
        return;
      }

      const newResourceId = (resInsert.data as { id: number }).id;

      // 2. Insert base English translation + mark submission approved + log audit entry
      await Promise.all([
        backend.from("resource_translations").insert({
          resource_id: newResourceId,
          lang: "en",
          title: sub.org_name,
          plain_summary: sub.raw_text,
          what_to_bring: sub.no_id_required
            ? "No ID required."
            : "Call or check the official source link for any required documents.",
          how_to_start_steps: [
            sub.phone ? `Call ${sub.phone} or visit ${sub.address || sub.city}` : `Visit ${sub.address || sub.city}`,
            `Hours: ${sub.hours_summary || "Check official source"}`,
          ],
        }),
        backend
          .from("ingestion_submissions")
          .update({
            moderation_status: "approved",
            published_resource_id: newResourceId,
          })
          .eq("id", sub.id),
        backend.from("verification_logs").insert({
          resource_id: newResourceId,
          action: "approved",
          note: `Approved and published from submission #${sub.id}`,
        }),
      ]);

      setPortalMessage(
        `Approved & published "${sub.org_name}" live to the directory and Universal Search!`
      );
      await loadModeratorData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(sub: IngestionSubmissionRow) {
    setBusyId(sub.id);
    setPortalMessage(null);
    try {
      const backend = getBackend();
      const { error } = await backend
        .from("ingestion_submissions")
        .update({ moderation_status: "rejected" })
        .eq("id", sub.id);

      if (error) {
        setPortalMessage(error.message || "Could not reject submission.");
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
              Role-scoped Better Auth + PostgreSQL RLS ensures only authorized verifiers
              approve flyers and publish live directory updates.
            </p>
          </div>
          {user && (
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-10 items-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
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
              title="Sign in to moderate & verify"
              subtitle="Sign in or create a Verifier account to approve incoming community flyers and confirm local services are open today."
              defaultRole="verifier"
              onAuthenticated={async (authUser, prof) => {
                setUser(authUser);
                setProfile(prof);
                await loadModeratorData();
              }}
            />
          </div>
        ) : (
          <div className="mt-6 space-y-7">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50/80 px-4 py-3 text-xs text-teal-950">
              <div>
                Signed in as{" "}
                <strong>{profile?.display_name ?? user.name ?? user.email}</strong> (
                {user.email}) · Role:{" "}
                <span className="rounded-full bg-teal-200/80 px-2 py-0.5 font-bold uppercase">
                  {profile?.role ?? "contributor"}
                </span>
              </div>
              {!isVerifier && (
                <button
                  type="button"
                  onClick={handleEnableVerifierRole}
                  className="inline-flex min-h-9 items-center rounded-xl bg-[#0b5d56] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#084742]"
                >
                  Enable Verifier Role
                </button>
              )}
            </div>

            {portalMessage && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-950"
              >
                {portalMessage}
              </div>
            )}

            {/* Pending Community Submissions Queue */}
            <section aria-labelledby="queue-heading">
              <div className="flex items-center justify-between gap-2">
                <h2 id="queue-heading" className="text-lg font-extrabold text-slate-950">
                  Community Flyer & Link Queue ({submissions.length})
                </h2>
                <Link
                  href="/submit"
                  className="inline-flex min-h-9 items-center rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
                >
                  + New Post
                </Link>
              </div>

              {submissions.length === 0 ? (
                <p className="mt-2.5 rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
                  No submissions in the queue yet. Try posting a sample flyer on{" "}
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
                                  ? "rounded-full bg-emerald-100 px-2.5 py-0.5 text-[0.7rem] font-bold text-emerald-900 uppercase"
                                  : sub.moderation_status === "rejected"
                                    ? "rounded-full bg-red-100 px-2.5 py-0.5 text-[0.7rem] font-bold text-red-900 uppercase"
                                    : "rounded-full bg-amber-100 px-2.5 py-0.5 text-[0.7rem] font-bold text-amber-950 uppercase"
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
                              className="inline-flex min-h-10 items-center rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                            >
                              Approve & Publish Live
                            </button>
                            <button
                              type="button"
                              disabled={busyId === sub.id}
                              onClick={() => handleReject(sub)}
                              className="inline-flex min-h-10 items-center rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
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

            {/* Live Directory Freshness Verification */}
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
                        {res.city} · Last verified:{" "}
                        {new Date(res.last_verified_at).toLocaleDateString()}
                      </p>
                    </div>
                    {isVerifier && (
                      <button
                        type="button"
                        disabled={busyId === res.id}
                        onClick={() => handleVerifyOpenToday(res.id, res.org_name)}
                        className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl bg-[#0b5d56] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#084742] disabled:opacity-60"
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
