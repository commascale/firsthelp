"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { APP_CONFIG } from "@/lib/config";
import {
  getBackend,
  type IngestionSubmissionRow,
  type ResourceRow,
} from "@/lib/backend";

interface SessionUser {
  id: string;
  email?: string;
  name?: string;
}

export default function VerifyPortalPage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [mode, setMode] = useState<"signin" | "signup">("signin");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [submissions, setSubmissions] = useState<IngestionSubmissionRow[]>([]);
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [portalMessage, setPortalMessage] = useState<string | null>(null);

  const loadModeratorData = useCallback(async () => {
    const backend = getBackend();
    const [subRes, resRes] = await Promise.all([
      backend
        .from("ingestion_submissions")
        .select(
          "id, input_type, org_name, category, city, county, raw_text, source_url, moderation_status, created_at"
        )
        .order("created_at", { ascending: false })
        .limit(20),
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
        const sessionUser = data?.session?.user ?? null;
        setUser(sessionUser);
        if (sessionUser) {
          await loadModeratorData();
        }
      } catch (err) {
        if (!cancelled) {
          setAuthError(
            err instanceof Error ? err.message : "Could not reach auth service."
          );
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

  async function handleAuthSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError(null);
    setPortalMessage(null);

    try {
      const backend = getBackend();
      if (mode === "signup") {
        const { error } = await backend.auth.signUp.email({
          email: email.trim(),
          password,
          name: fullName.trim() || "Community Verifier",
        });
        if (error) {
          setAuthError(
            error.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
              ? "That email is already registered. Switch to Sign In."
              : error.message || "Could not create verifier account."
          );
          return;
        }
      }

      const signInRes = await backend.auth.signIn.email({
        email: email.trim(),
        password,
      });

      if (signInRes.error) {
        setAuthError(
          signInRes.error.code === "INVALID_EMAIL_OR_PASSWORD"
            ? "Invalid email or password."
            : signInRes.error.message || "Could not sign in."
        );
        return;
      }

      const { data } = await backend.auth.getSession();
      setUser(data?.session?.user ?? null);
      setPassword("");
      await loadModeratorData();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    const backend = getBackend();
    await backend.auth.signOut();
    setUser(null);
    setSubmissions([]);
    setResources([]);
    setPortalMessage("Signed out.");
  }

  async function handleVerifyOpenToday(resourceId: number, orgName: string) {
    setPortalMessage(null);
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

    setPortalMessage(`Confirmed "${orgName}" open today — audit log saved.`);
    await loadModeratorData();
  }

  async function handleModerateSubmission(
    sub: IngestionSubmissionRow,
    decision: "approved" | "rejected"
  ) {
    setPortalMessage(null);
    const backend = getBackend();
    const { error } = await backend
      .from("ingestion_submissions")
      .update({ moderation_status: decision })
      .eq("id", sub.id);

    if (error) {
      setPortalMessage(error.message || "Could not update submission.");
      return;
    }

    setPortalMessage(`Submission "${sub.org_name}" marked ${decision}.`);
    await loadModeratorData();
  }

  return (
    <div className="min-h-screen bg-[#fafaf8] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="text-lg font-extrabold text-teal-900">
            {APP_CONFIG.name}
          </Link>
          <nav aria-label="Primary" className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Help Hub
            </Link>
            <Link
              href="/submit"
              className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Submit a Flyer
            </Link>
            {user && (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex min-h-9 items-center rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Sign Out
              </button>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-extrabold text-slate-900">
          Community & Nonprofit Verifier Portal
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Help-seekers never sign in. Better Auth + Postgres RLS protects this moderation
          queue so trusted volunteers and nonprofits keep listings accurate.
        </p>

        {checkingAuth ? (
          <p className="mt-6 text-sm text-slate-600">Checking sign-in...</p>
        ) : !user ? (
          <section
            aria-labelledby="auth-form-heading"
            className="mt-6 max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            <div className="flex gap-2">
              <button
                type="button"
                aria-pressed={mode === "signin"}
                onClick={() => {
                  setMode("signin");
                  setAuthError(null);
                }}
                className={
                  mode === "signin"
                    ? "min-h-9 flex-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white"
                    : "min-h-9 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
                }
              >
                Sign In
              </button>
              <button
                type="button"
                aria-pressed={mode === "signup"}
                onClick={() => {
                  setMode("signup");
                  setAuthError(null);
                }}
                className={
                  mode === "signup"
                    ? "min-h-9 flex-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white"
                    : "min-h-9 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
                }
              >
                Create Verifier Account
              </button>
            </div>

            <h2 id="auth-form-heading" className="mt-4 text-lg font-bold text-slate-900">
              {mode === "signin" ? "Sign in to moderate" : "Create a verifier account"}
            </h2>

            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-4">
              {mode === "signup" && (
                <div>
                  <label
                    htmlFor="verifier-name"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Full Name
                  </label>
                  <input
                    id="verifier-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    enterKeyHint="next"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="verifier-email"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Email Address
                </label>
                <input
                  id="verifier-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="verifier-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="text-xs font-medium text-teal-800 underline"
                  >
                    {showPassword ? "Hide password" : "Show password"}
                  </button>
                </div>
                <p id="password-hint" className="mt-0.5 text-xs text-slate-500">
                  Minimum 8 characters.
                </p>
                <input
                  id="verifier-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  aria-describedby="password-hint"
                  enterKeyHint="done"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              {authError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-900"
                >
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-teal-800 disabled:opacity-60"
              >
                {authBusy
                  ? "Working..."
                  : mode === "signin"
                    ? "Sign In"
                    : "Create Account"}
              </button>
            </form>
          </section>
        ) : (
          <div className="mt-6 space-y-8">
            <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-xs text-teal-950">
              Signed in as <strong>{user.name ?? user.email ?? user.id}</strong> (
              {user.email}) — RLS authenticated verifier session active.
            </div>

            {portalMessage && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900"
              >
                {portalMessage}
              </div>
            )}

            {/* Incoming Community Submissions Queue */}
            <section aria-labelledby="queue-heading">
              <h2 id="queue-heading" className="text-lg font-bold text-slate-900">
                Community Flyer & Link Queue ({submissions.length})
              </h2>
              {submissions.length === 0 ? (
                <p className="mt-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
                  No submissions yet. Try adding one on the{" "}
                  <Link href="/submit" className="font-semibold text-teal-800 underline">
                    Submit a Flyer
                  </Link>{" "}
                  page.
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {submissions.map((sub) => (
                    <article
                      key={sub.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900">
                            {sub.org_name}
                          </h3>
                          <p className="text-xs text-slate-600">
                            {sub.city} · {sub.county} · {sub.category} ·{" "}
                            <span className="font-semibold uppercase">
                              {sub.moderation_status}
                            </span>
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleModerateSubmission(sub, "approved")}
                            className="inline-flex min-h-9 items-center rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleModerateSubmission(sub, "rejected")}
                            className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-700">
                        {sub.raw_text}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Live Freshness Verification */}
            <section aria-labelledby="freshness-heading">
              <h2 id="freshness-heading" className="text-lg font-bold text-slate-900">
                Live Directory Freshness ({resources.length})
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {resources.map((res) => (
                  <article
                    key={res.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{res.org_name}</h3>
                      <p className="text-xs text-slate-600">
                        {res.city} · Last verified:{" "}
                        {new Date(res.last_verified_at).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleVerifyOpenToday(res.id, res.org_name)}
                      className="inline-flex min-h-9 shrink-0 items-center rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                      Confirm Open Today
                    </button>
                  </article>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
