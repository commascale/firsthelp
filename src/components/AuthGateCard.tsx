"use client";

import { useEffect, useState, type FormEvent } from "react";
import { getBackend, type VerifierProfileRow } from "@/lib/backend";
import { savePendingProfileDraft } from "@/lib/authProfile";

export interface AuthenticatedUser {
  id: string;
  email?: string;
  name?: string;
}

interface AuthGateCardProps {
  title: string;
  subtitle?: string;
  callbackPath?: string;
  onAuthenticated?: (
    user: AuthenticatedUser,
    profile: VerifierProfileRow | null
  ) => void;
}

export function AuthGateCard({
  title,
  subtitle,
  callbackPath,
}: AuthGateCardProps) {
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [organization, setOrganization] = useState("");
  const [showProfileFields, setShowProfileFields] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  async function sendLink(targetEmail: string) {
    setBusy(true);
    setErrorMsg(null);

    try {
      const backend = getBackend();
      const trimmedEmail = targetEmail.trim().toLowerCase();
      if (!trimmedEmail || !trimmedEmail.includes("@")) {
        setErrorMsg("Enter a valid email address.");
        return;
      }

      if (fullName.trim() || organization.trim()) {
        savePendingProfileDraft({
          email: trimmedEmail,
          displayName: fullName.trim(),
          organization: organization.trim(),
        });
      }

      const resolvedPath =
        callbackPath ||
        (typeof window !== "undefined" ? window.location.pathname : "/");
      const callbackURL =
        typeof window !== "undefined"
          ? new URL(resolvedPath, window.location.origin).href
          : resolvedPath;

      const res = await backend.auth.signIn.magicLink({
        email: trimmedEmail,
        callbackURL,
      });

      if (res.error) {
        const code = res.error.code || "";
        if (code === "over_request_rate_limit") {
          setErrorMsg("Too many link requests. Please wait a minute and try again.");
        } else if (res.error.status === 500) {
          setErrorMsg(
            "Could not deliver to that address. Please use a real email address (test domains like example.com are not supported)."
          );
        } else {
          setErrorMsg(res.error.message || "Could not send sign-in link.");
        }
        return;
      }

      setSentTo(trimmedEmail);
      setCooldownSeconds(60);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not send sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await sendLink(email);
  }

  return (
    <section
      aria-labelledby="auth-gate-heading"
      className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
    >
      <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
        <span aria-hidden="true">✦</span> Passwordless sign-in
      </div>

      <h2 id="auth-gate-heading" className="mt-3 text-lg font-semibold text-slate-950">
        {title}
      </h2>
      {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}

      {sentTo ? (
        <div className="mt-5 space-y-4">
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-950"
          >
            <p className="font-semibold">Check your email for your sign-in link</p>
            <p className="mt-1 text-xs leading-relaxed text-emerald-900">
              We sent a one-click link from <strong>FirstHelp</strong> to{" "}
              <strong className="break-all">{sentTo}</strong>. Open it on this device
              to sign in automatically — no password required.
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={busy || cooldownSeconds > 0}
              onClick={() => sendLink(sentTo)}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50"
            >
              {busy
                ? "Sending..."
                : cooldownSeconds > 0
                  ? `Resend link (${cooldownSeconds}s)`
                  : "Resend link"}
            </button>
            <button
              type="button"
              onClick={() => {
                setSentTo(null);
                setErrorMsg(null);
                setCooldownSeconds(0);
              }}
              className="text-xs font-medium text-[#0b5d56] hover:underline"
            >
              Use a different email
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="auth-email"
              className="block text-sm font-medium text-slate-800"
            >
              Email address
            </label>
            <input
              id="auth-email"
              name="email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              enterKeyHint="send"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@organization.org"
              className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
            />
            <p className="mt-1.5 text-xs text-slate-500">
              We&apos;ll email you a one-click magic link — works for both new and
              returning accounts with no password to remember.
            </p>
          </div>

          <div>
            <button
              type="button"
              aria-expanded={showProfileFields}
              onClick={() => setShowProfileFields((prev) => !prev)}
              className="text-xs font-medium text-[#0b5d56] hover:underline"
            >
              {showProfileFields
                ? "Hide optional name & organization"
                : "+ First time? Add your name & organization (optional)"}
            </button>

            {showProfileFields && (
              <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div>
                  <label
                    htmlFor="auth-fullname"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Full name (optional)
                  </label>
                  <input
                    id="auth-fullname"
                    name="name"
                    type="text"
                    autoComplete="name"
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Amina Hassan"
                    className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="auth-org"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Organization (optional)
                  </label>
                  <input
                    id="auth-org"
                    name="organization"
                    type="text"
                    autoComplete="organization"
                    maxLength={160}
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="Community Food Pantry or Mutual Aid"
                    className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900"
            >
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#0b5d56] px-4 text-sm font-semibold text-white transition hover:bg-[#084742] disabled:opacity-60"
          >
            {busy ? "Sending sign-in link..." : "Email me a sign-in link"}
          </button>
        </form>
      )}
    </section>
  );
}
