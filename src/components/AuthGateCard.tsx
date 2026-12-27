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
  subtitle?: string;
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
              ? "An account with that email already exists. Switch to Sign in."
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
            insertRes.error.message || "Signed in, but could not finish setting up your profile."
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
      className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-6"
    >
      <h2 id="auth-gate-heading" className="text-base font-semibold text-slate-950">
        {title}
      </h2>
      {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}

      <div className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
        <button
          type="button"
          aria-pressed={mode === "signin"}
          onClick={() => {
            setMode("signin");
            setErrorMsg(null);
          }}
          className={
            mode === "signin"
              ? "min-h-10 rounded-md bg-white px-3 text-sm font-medium text-slate-950 shadow-2xs"
              : "min-h-10 rounded-md px-3 text-sm font-medium text-slate-600 hover:text-slate-900"
          }
        >
          Sign in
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
              ? "min-h-10 rounded-md bg-white px-3 text-sm font-medium text-slate-950 shadow-2xs"
              : "min-h-10 rounded-md px-3 text-sm font-medium text-slate-600 hover:text-slate-900"
          }
        >
          Create account
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {mode === "signup" && (
          <>
            <div>
              <label
                htmlFor="auth-fullname"
                className="block text-sm font-medium text-slate-800"
              >
                Full name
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
                placeholder="Amina Hassan"
                className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="auth-org"
                className="block text-sm font-medium text-slate-800"
              >
                Organization (optional)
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
                placeholder="Community Food Pantry or Mutual Aid"
                className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
              />
            </div>
          </>
        )}

        <div>
          <label
            htmlFor="auth-email"
            className="block text-sm font-medium text-slate-800"
          >
            Email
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
            className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="auth-password"
              className="block text-sm font-medium text-slate-800"
            >
              Password
            </label>
            <button
              type="button"
              aria-pressed={showPassword}
              onClick={() => setShowPassword((prev) => !prev)}
              className="text-xs font-medium text-[#0b5d56] hover:underline"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
          <input
            id="auth-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            aria-describedby={mode === "signup" ? "auth-password-hint" : undefined}
            enterKeyHint="done"
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
          />
          {mode === "signup" && (
            <p id="auth-password-hint" className="mt-1 text-xs text-slate-500">
              Minimum 8 characters.
            </p>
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
          className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#0b5d56] px-4 text-sm font-medium text-white transition hover:bg-[#084742] disabled:opacity-60"
        >
          {busy
            ? mode === "signin"
              ? "Signing in..."
              : "Creating account..."
            : mode === "signin"
              ? "Sign in"
              : "Create account"}
        </button>
      </form>
    </section>
  );
}
