"use client";

import { useState, type FormEvent } from "react";
import { getBackend, type VerifierProfileRow } from "@/lib/backend";

export interface AuthenticatedUser {
  id: string;
  email?: string;
  name?: string;
}

interface AuthGateCardProps {
  title: string;
  subtitle: string;
  onAuthenticated: (
    user: AuthenticatedUser,
    profile: VerifierProfileRow | null
  ) => void;
}

export function AuthGateCard({
  title,
  subtitle,
  onAuthenticated,
}: AuthGateCardProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [organization, setOrganization] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);

    try {
      const backend = getBackend();
      const trimmedEmail = email.trim();
      const trimmedName =
        fullName.trim() || trimmedEmail.split("@")[0] || "Community Member";

      if (mode === "signup") {
        const signUpRes = await backend.auth.signUp.email({
          email: trimmedEmail,
          password,
          name: trimmedName,
        });
        if (signUpRes.error) {
          setErrorMsg(
            signUpRes.error.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
              ? "An account with that email already exists. Switch to Sign In."
              : signUpRes.error.message || "Could not create account."
          );
          return;
        }
      }

      const signInRes = await backend.auth.signIn.email({
        email: trimmedEmail,
        password,
      });

      if (signInRes.error) {
        setErrorMsg(
          signInRes.error.code === "INVALID_EMAIL_OR_PASSWORD"
            ? "Incorrect email or password."
            : signInRes.error.message || "Could not sign in."
        );
        return;
      }

      const { data: sessionData } = await backend.auth.getSession();
      const sessionUser = sessionData?.session?.user as AuthenticatedUser | undefined;
      if (!sessionUser) {
        setErrorMsg("Signed in, but no active session was returned. Please try again.");
        return;
      }

      // Least-privilege: new profiles ALWAYS start as 'contributor' (RLS enforces role = 'contributor')
      const existingRes = await backend
        .from("verifier_profiles")
        .select("user_id, display_name, organization, role, created_at")
        .eq("user_id", sessionUser.id)
        .maybeSingle();

      let profile = (existingRes.data ?? null) as VerifierProfileRow | null;

      if (!profile) {
        const insertRes = await backend
          .from("verifier_profiles")
          .insert({
            user_id: sessionUser.id,
            display_name: sessionUser.name || trimmedName,
            organization: organization.trim(),
            role: "contributor",
          })
          .select("user_id, display_name, organization, role, created_at")
          .single();

        if (insertRes.error) {
          setErrorMsg(
            insertRes.error.message || "Signed in, but could not initialize contributor profile."
          );
          return;
        }
        profile = insertRes.data as VerifierProfileRow;
      }

      setPassword("");
      onAuthenticated(sessionUser, profile);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="auth-gate-heading"
      className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
    >
      <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-[#0b5d56]">
        <span aria-hidden="true">🔒</span>
        Authorized Login Required for Posting & Moderation
      </div>

      <h2 id="auth-gate-heading" className="mt-3 text-xl font-extrabold text-slate-950">
        {title}
      </h2>
      <p className="mt-1 text-sm text-slate-600">{subtitle}</p>

      <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
        <button
          type="button"
          aria-pressed={mode === "signin"}
          onClick={() => {
            setMode("signin");
            setErrorMsg(null);
          }}
          className={
            mode === "signin"
              ? "min-h-11 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-950 shadow-xs"
              : "min-h-11 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
          }
        >
          Sign In
        </button>
        <button
          type="button"
          aria-pressed={mode === "signup"}
          onClick={() => {
            setMode("signup");
            setErrorMsg(null);
          }}
          className={
            mode === "signup"
              ? "min-h-11 rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-950 shadow-xs"
              : "min-h-11 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
          }
        >
          Create Account
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {mode === "signup" && (
          <>
            <div>
              <label
                htmlFor="auth-fullname"
                className="block text-xs font-semibold text-slate-800"
              >
                Full Name
              </label>
              <input
                id="auth-fullname"
                name="name"
                type="text"
                autoComplete="name"
                enterKeyHint="next"
                maxLength={120}
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Amina Hassan"
                className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="auth-org"
                className="block text-xs font-semibold text-slate-800"
              >
                Organization or Community Group (optional)
              </label>
              <input
                id="auth-org"
                name="organization"
                type="text"
                autoComplete="organization"
                enterKeyHint="next"
                maxLength={160}
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                placeholder="e.g., Dearborn Food Mutual Aid"
                className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm"
              />
            </div>
          </>
        )}

        <div>
          <label
            htmlFor="auth-email"
            className="block text-xs font-semibold text-slate-800"
          >
            Email Address
          </label>
          <input
            id="auth-email"
            name="email"
            type="email"
            autoComplete="username"
            spellCheck={false}
            enterKeyHint="next"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@organization.org"
            className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="auth-password"
              className="block text-xs font-semibold text-slate-800"
            >
              Password
            </label>
            <button
              type="button"
              aria-pressed={showPassword}
              onClick={() => setShowPassword((prev) => !prev)}
              className="min-h-9 text-xs font-semibold text-[#0b5d56] underline underline-offset-2"
            >
              {showPassword ? "Hide password" : "Show password"}
            </button>
          </div>
          <p id="auth-password-hint" className="mt-0.5 text-xs text-slate-600">
            At least 8 characters.
          </p>
          <input
            id="auth-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            aria-describedby="auth-password-hint"
            enterKeyHint="done"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm"
          />
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
          >
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#0b5d56] px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#084742] disabled:opacity-60"
        >
          {busy
            ? "Signing in..."
            : mode === "signin"
              ? "Sign In"
              : "Create Contributor Account"}
        </button>
      </form>
    </section>
  );
}
