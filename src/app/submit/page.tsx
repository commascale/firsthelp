"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { APP_CONFIG, type CategoryCode } from "@/lib/config";
import {
  getBackend,
  type IngestionSubmissionRow,
  type VerifierProfileRow,
} from "@/lib/backend";
import { AppShell } from "@/components/AppShell";
import { AuthGateCard, type AuthenticatedUser } from "@/components/AuthGateCard";

export default function SubmitResourcePage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [profile, setProfile] = useState<VerifierProfileRow | null>(null);
  const [mySubmissions, setMySubmissions] = useState<IngestionSubmissionRow[]>([]);

  const [inputType, setInputType] = useState<
    "social_post" | "municipal_url" | "flyer_image" | "manual_entry"
  >("social_post");
  const [orgName, setOrgName] = useState("");
  const [category, setCategory] = useState<CategoryCode>("food");
  const [city, setCity] = useState("Detroit");
  const [county, setCounty] = useState("Wayne");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [hoursSummary, setHoursSummary] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [rawText, setRawText] = useState("");
  const [isFree, setIsFree] = useState(true);
  const [noIdRequired, setNoIdRequired] = useState(true);
  const [walkIn, setWalkIn] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadMySubmissions = useCallback(async (userId: string) => {
    const backend = getBackend();
    const { data, error } = await backend
      .from("ingestion_submissions")
      .select(
        "id, submitted_by, input_type, org_name, category, city, county, address, phone, hours_summary, is_free, no_id_required, walk_in, languages_spoken, raw_text, source_url, moderation_status, published_resource_id, created_at"
      )
      .eq("submitted_by", userId)
      .order("created_at", { ascending: false })
      .limit(15);

    if (!error) {
      setMySubmissions((data ?? []) as IngestionSubmissionRow[]);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function init() {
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
          await loadMySubmissions(sessionUser.id);
        }
      } finally {
        if (!cancelled) setCheckingAuth(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [loadMySubmissions]);

  async function handleSignOut() {
    const backend = getBackend();
    await backend.auth.signOut();
    setUser(null);
    setProfile(null);
    setMySubmissions([]);
    setStatusMessage(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) return;
    setSubmitting(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const backend = getBackend();
      const { error } = await backend.from("ingestion_submissions").insert({
        submitted_by: user.id,
        input_type: inputType,
        org_name: orgName.trim(),
        category,
        city: city.trim(),
        county,
        address: address.trim() || `${city.trim()}, MI`,
        phone: phone.trim() || null,
        hours_summary: hoursSummary.trim() || "Check official source for hours",
        is_free: isFree,
        no_id_required: noIdRequired,
        walk_in: walkIn,
        raw_text: rawText.trim(),
        source_url: sourceUrl.trim() || null,
        moderation_status: "pending",
      });

      if (error) {
        setErrorMessage(
          error.message || "Could not submit your post. Ensure you are signed in."
        );
        return;
      }

      setStatusMessage(
        "Posted to the Community Verifier queue! Verifiers can approve & publish it live in one click."
      );
      setOrgName("");
      setAddress("");
      setPhone("");
      setHoursSummary("");
      setSourceUrl("");
      setRawText("");
      await loadMySubmissions(user.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Unexpected submission error.");
    } finally {
      setSubmitting(false);
    }
  }

  function fillSampleFlyer() {
    setInputType("social_post");
    setOrgName("Hamtramck Community Saturday Food Drive");
    setCategory("food");
    setCity("Hamtramck");
    setCounty("Wayne");
    setAddress("9500 Joseph Campau Ave, Hamtramck, MI 48212");
    setPhone("(313) 555-0194");
    setHoursSummary("Saturdays 10:00 AM – 1:00 PM");
    setSourceUrl("https://www.gcfb.org/get-help/");
    setIsFree(true);
    setNoIdRequired(true);
    setWalkIn(true);
    setRawText(
      "FREE fresh produce & halal pantry boxes this Saturday 10:00 AM – 1:00 PM on Joseph Campau Ave in Hamtramck. Walk-up & drive-up welcome. NO ID REQUIRED. Arabic, Bengali, Bosnian, and English volunteers on site."
    );
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-950 sm:text-3xl">
              Post a Local Flyer, Event, or County Resource
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Help-seekers browse anonymously. Posting requires an authorized account
              enforced by Better Auth + PostgreSQL Row-Level Security.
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
            Checking authorization...
          </div>
        ) : !user ? (
          <div className="mt-6">
            <AuthGateCard
              title="Sign in to post a community resource"
              subtitle="Create a free authorized contributor or verifier account to submit flyers, food drives, or municipal links. Unauthenticated posting is blocked at the database layer."
              defaultRole="contributor"
              onAuthenticated={async (authUser, prof) => {
                setUser(authUser);
                setProfile(prof);
                await loadMySubmissions(authUser.id);
              }}
            />
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Signed-in contributor strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-200 bg-teal-50/80 px-4 py-3 text-xs text-teal-950">
              <div>
                Signed in as{" "}
                <strong>{profile?.display_name ?? user.name ?? user.email}</strong>
                {profile?.organization ? ` · ${profile.organization}` : ""} ·{" "}
                <span className="rounded-full bg-teal-200/80 px-2 py-0.5 font-bold uppercase">
                  {profile?.role ?? "contributor"}
                </span>
              </div>
              <button
                type="button"
                onClick={fillSampleFlyer}
                className="inline-flex min-h-9 items-center rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-[#0b5d56] shadow-2xs ring-1 ring-teal-300 hover:bg-teal-50"
              >
                Load Sample Metro Detroit Flyer
              </button>
            </div>

            {/* Posting Form */}
            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="input-type"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Source Type
                  </label>
                  <select
                    id="input-type"
                    value={inputType}
                    onChange={(e) =>
                      setInputType(
                        e.target.value as
                          | "social_post"
                          | "municipal_url"
                          | "flyer_image"
                          | "manual_entry"
                      )
                    }
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
                  >
                    <option value="social_post">Nonprofit Social Post (IG / FB)</option>
                    <option value="municipal_url">County / Municipal Web Page</option>
                    <option value="flyer_image">Community Flyer Details</option>
                    <option value="manual_entry">Direct Nonprofit Update</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="submission-category"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Need Category
                  </label>
                  <select
                    id="submission-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CategoryCode)}
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
                  >
                    <option value="newcomer">New to the Country</option>
                    <option value="food">Food & Pantries</option>
                    <option value="addiction">Addiction & Recovery</option>
                    <option value="housing">Shelter & Housing</option>
                    <option value="legal">Legal Aid</option>
                    <option value="health">Free Health</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="org-name"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Organization or Event Name
                </label>
                <input
                  id="org-name"
                  name="orgName"
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="e.g., Hamtramck Saturday Pantry"
                  className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base sm:text-sm"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="city-input"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    City
                  </label>
                  <input
                    id="city-input"
                    name="city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="county-input"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    County
                  </label>
                  <select
                    id="county-input"
                    value={county}
                    onChange={(e) => setCounty(e.target.value)}
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
                  >
                    {APP_CONFIG.counties.map((c) => (
                      <option key={c} value={c}>
                        {c} County
                      </option>
                    ))}
                    <option value="Other">Other / Outside Metro Detroit</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="address-input"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Street Address
                  </label>
                  <input
                    id="address-input"
                    name="address"
                    type="text"
                    autoComplete="street-address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street, City, MI ZIP"
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="phone-input"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Phone Number (optional)
                  </label>
                  <input
                    id="phone-input"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(313) 555-0100"
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base sm:text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="hours-input"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Hours / Schedule
                  </label>
                  <input
                    id="hours-input"
                    name="hoursSummary"
                    type="text"
                    value={hoursSummary}
                    onChange={(e) => setHoursSummary(e.target.value)}
                    placeholder="e.g., Sat 10 AM – 1 PM"
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="source-url"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Official Source URL
                  </label>
                  <input
                    id="source-url"
                    name="sourceUrl"
                    type="url"
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    placeholder="https://..."
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base sm:text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3 rounded-2xl bg-slate-50 p-3.5">
                <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={isFree}
                    onChange={(e) => setIsFree(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  100% Free
                </label>
                <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={noIdRequired}
                    onChange={(e) => setNoIdRequired(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  No ID Needed
                </label>
                <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={walkIn}
                    onChange={(e) => setWalkIn(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Walk-In Welcome
                </label>
              </div>

              <div>
                <label
                  htmlFor="raw-text"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Plain-Language Summary & Flyer Details
                </label>
                <textarea
                  id="raw-text"
                  name="rawText"
                  rows={4}
                  required
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Paste the flyer details, languages spoken, what to bring, or eligibility notes..."
                  className="mt-1 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base sm:text-sm"
                />
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-red-900"
                >
                  {errorMessage}
                </div>
              )}

              {statusMessage && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
                >
                  {statusMessage}{" "}
                  <Link href="/verify" className="font-bold underline">
                    Open Verifier Portal →
                  </Link>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#0b5d56] px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#084742] disabled:opacity-60"
              >
                {submitting ? "Posting..." : "Submit Verified Listing for Review"}
              </button>
            </form>

            {/* User's Own Submissions Tracker */}
            <section aria-labelledby="my-posts-heading">
              <h2 id="my-posts-heading" className="text-lg font-extrabold text-slate-950">
                Your Submitted Posts ({mySubmissions.length})
              </h2>
              {mySubmissions.length === 0 ? (
                <p className="mt-2 rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
                  You haven&apos;t posted any community resources yet.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {mySubmissions.map((sub) => (
                    <article
                      key={sub.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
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
                      </p>
                      <p className="mt-1.5 text-xs text-slate-700 line-clamp-2">
                        {sub.raw_text}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
