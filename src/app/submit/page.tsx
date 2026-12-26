"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { APP_CONFIG, LANGUAGES, type CategoryCode, type LangCode } from "@/lib/config";
import {
  getBackend,
  type IngestionSubmissionRow,
  type SourceChannel,
  type VerifierProfileRow,
} from "@/lib/backend";
import { parseSocialCaption } from "@/lib/captionParser";
import { isValidHttpUrl } from "@/lib/urlSafety";
import { AppShell } from "@/components/AppShell";
import { AuthGateCard, type AuthenticatedUser } from "@/components/AuthGateCard";

const SAMPLE_SOCIAL_CAPTIONS = [
  {
    id: "ig-hamtramck",
    label: "Instagram: Hamtramck Saturday Food Drive",
    channel: "instagram_caption" as SourceChannel,
    caption:
      "Hamtramck Community Saturday Food Drive (Demo) — FREE fresh produce & halal pantry boxes this Saturday 10:00 AM – 1:00 PM at 9500 Joseph Campau Ave, Hamtramck, MI 48212. Walk-up & drive-up welcome! NO ID REQUIRED. Call (866) 453-2637 or visit https://www.gcfb.org/get-help/ — Arabic, Bengali, Bosnian, and English volunteers on site. #MetroDetroit #FreeFood",
  },
  {
    id: "fb-warren",
    label: "Facebook: Warren Free Narcan Pop-Up",
    channel: "facebook_post" as SourceChannel,
    caption:
      "Warren Peer Recovery & Free Narcan Walk-In (Demo) — Pop-up clinic Thursday 2:00 PM - 6:00 PM at 27690 Van Dyke Ave, Warren, MI 48093. Free anonymous Narcan nasal spray kits and recovery coaching. No ID needed, walk-in welcome. Call (833) 202-4673 or https://www.familiesagainstnarcotics.org/ — English, Arabic, Bosnian support.",
  },
  {
    id: "wa-dearborn",
    label: "WhatsApp: Dearborn ESL Welcome Circle",
    channel: "whatsapp_flyer" as SourceChannel,
    caption:
      "Dearborn Evening ESL & Newcomer Help Desk (Demo) — Free beginner English circle & school enrollment help Tuesday 5:30 PM – 7:30 PM at 16301 Michigan Ave, Dearborn, MI 48126. Walk-in, no ID needed. Arabic & English volunteers. Call (313) 943-2330 · https://dearbornlibrary.org/",
  },
] as const;

export default function SubmitResourcePage() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [profile, setProfile] = useState<VerifierProfileRow | null>(null);
  const [mySubmissions, setMySubmissions] = useState<IngestionSubmissionRow[]>([]);

  const [sourceChannel, setSourceChannel] = useState<SourceChannel>("instagram_caption");
  const [rawCaption, setRawCaption] = useState("");
  const [extractedSummary, setExtractedSummary] = useState<string[]>([]);

  const [orgName, setOrgName] = useState("");
  const [category, setCategory] = useState<CategoryCode>("food");
  const [city, setCity] = useState("Detroit");
  const [county, setCounty] = useState("Wayne");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [hoursSummary, setHoursSummary] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [isFree, setIsFree] = useState(true);
  const [noIdRequired, setNoIdRequired] = useState(true);
  const [walkIn, setWalkIn] = useState(true);
  const [isEvent, setIsEvent] = useState(false);
  const [eventStartsAt, setEventStartsAt] = useState("");
  const [eventEndsAt, setEventEndsAt] = useState("");
  const [languagesSpoken, setLanguagesSpoken] = useState<LangCode[]>(["en"]);

  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadMySubmissions = useCallback(async (userId: string) => {
    const backend = getBackend();
    const { data, error } = await backend
      .from("ingestion_submissions")
      .select(
        "id, submitted_by, input_type, source_channel, org_name, category, city, county, address, phone, hours_summary, is_free, no_id_required, walk_in, is_event, event_starts_at, event_ends_at, languages_spoken, raw_text, source_url, moderation_status, published_resource_id, created_at"
      )
      .eq("submitted_by", userId)
      .order("created_at", { ascending: false })
      .limit(15);

    if (error) {
      setErrorMessage(error.message || "Could not load your submissions.");
      return;
    }
    setMySubmissions((data ?? []) as IngestionSubmissionRow[]);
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

  function runCaptionAutoExtract(captionInput: string) {
    if (!captionInput.trim()) return;
    const parsed = parseSocialCaption(captionInput);
    setOrgName(parsed.orgName);
    setCategory(parsed.category);
    setCity(parsed.city);
    setCounty(parsed.county);
    if (parsed.address) setAddress(parsed.address);
    if (parsed.phone) setPhone(parsed.phone);
    if (parsed.hoursSummary) setHoursSummary(parsed.hoursSummary);
    if (parsed.sourceUrl) setSourceUrl(parsed.sourceUrl);
    setIsFree(parsed.isFree);
    setNoIdRequired(parsed.noIdRequired);
    setWalkIn(parsed.walkIn);
    setIsEvent(parsed.isEvent);
    if (parsed.eventStartsAt) setEventStartsAt(parsed.eventStartsAt);
    if (parsed.eventEndsAt) setEventEndsAt(parsed.eventEndsAt);
    setLanguagesSpoken(parsed.languagesSpoken);
    setExtractedSummary(parsed.extractedFields);
    setErrorMessage(null);
  }

  function toggleSpokenLang(code: LangCode) {
    setLanguagesSpoken((prev) =>
      prev.includes(code)
        ? prev.length > 1
          ? prev.filter((c) => c !== code)
          : prev
        : [...prev, code]
    );
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) return;
    setErrorMessage(null);
    setStatusMessage(null);

    if (sourceUrl.trim() && !isValidHttpUrl(sourceUrl)) {
      setErrorMessage(
        "Source URL must be a valid https:// or http:// link without credentials."
      );
      return;
    }

    if (isEvent && eventStartsAt && eventEndsAt) {
      if (new Date(eventEndsAt) <= new Date(eventStartsAt)) {
        setErrorMessage("Event end time must be after the start time.");
        return;
      }
    }

    const inputType =
      sourceChannel === "instagram_caption" ||
      sourceChannel === "facebook_post" ||
      sourceChannel === "bluesky_feed" ||
      sourceChannel === "meta_partner_api"
        ? "social_post"
        : sourceChannel === "whatsapp_flyer"
          ? "flyer_image"
          : sourceChannel === "rss_ical_feed"
            ? "municipal_url"
            : "manual_entry";

    setSubmitting(true);
    try {
      const backend = getBackend();
      const { error } = await backend.from("ingestion_submissions").insert({
        submitted_by: user.id,
        input_type: inputType,
        source_channel: sourceChannel,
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
        is_event: isEvent,
        event_starts_at: isEvent && eventStartsAt ? new Date(eventStartsAt).toISOString() : null,
        event_ends_at: isEvent && eventEndsAt ? new Date(eventEndsAt).toISOString() : null,
        languages_spoken: languagesSpoken,
        raw_text: rawCaption.trim(),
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
        isEvent
          ? "Pop-up event submitted to the Verifier queue! Once approved, it will auto-expire cleanly after its end time."
          : "Submitted to the Community Verifier queue! Once approved, it publishes live automatically."
      );
      setOrgName("");
      setAddress("");
      setPhone("");
      setHoursSummary("");
      setSourceUrl("");
      setRawCaption("");
      setExtractedSummary([]);
      setIsEvent(false);
      setEventStartsAt("");
      setEventEndsAt("");
      await loadMySubmissions(user.id);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Unexpected submission error.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-950 sm:text-3xl">
              Post a Social Flyer, Pop-Up Drive, or County Link
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Paste any Instagram, Facebook, or WhatsApp flyer caption to auto-extract
              fields instantly. Posting requires authorized login enforced by Postgres RLS.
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
            Checking authorization...
          </div>
        ) : !user ? (
          <div className="mt-6">
            <AuthGateCard
              title="Sign in to post a community resource"
              subtitle="Create a free authorized contributor account to submit Instagram/Facebook flyers, pop-up food drives, or county links. Unauthenticated posting is blocked at the PostgreSQL layer."
              onAuthenticated={async (authUser, prof) => {
                setUser(authUser);
                setProfile(prof);
                await loadMySubmissions(authUser.id);
              }}
            />
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Smart Social Caption Extractor Box */}
            <section
              aria-labelledby="smart-extract-heading"
              className="rounded-3xl border border-teal-200 bg-teal-50/70 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="smart-extract-heading" className="text-sm font-extrabold text-teal-950">
                  Step 1 — Paste Instagram / Facebook / WhatsApp Flyer & Auto-Extract
                </h2>
                <span className="rounded-full bg-teal-200/80 px-2.5 py-0.5 text-xs font-bold text-teal-950 uppercase">
                  {profile?.role ?? "contributor"}
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-2">
                {SAMPLE_SOCIAL_CAPTIONS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => {
                      setSourceChannel(sample.channel);
                      setRawCaption(sample.caption);
                      runCaptionAutoExtract(sample.caption);
                    }}
                    className="inline-flex min-h-10 items-center rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-[#0b5d56] shadow-2xs ring-1 ring-teal-300 hover:bg-teal-50"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>

              <div className="mt-3">
                <label
                  htmlFor="raw-caption-box"
                  className="block text-xs font-semibold text-teal-950"
                >
                  Paste raw social post, flyer text, or newsletter blurb
                </label>
                <textarea
                  id="raw-caption-box"
                  rows={4}
                  maxLength={4000}
                  value={rawCaption}
                  onChange={(e) => setRawCaption(e.target.value)}
                  placeholder="Paste any nonprofit Instagram caption, Facebook food-drive post, or WhatsApp announcement..."
                  className="mt-1 block w-full rounded-2xl border border-teal-300 bg-white px-3.5 py-2.5 text-base sm:text-sm"
                />
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => runCaptionAutoExtract(rawCaption)}
                    disabled={!rawCaption.trim()}
                    className="inline-flex min-h-11 items-center rounded-xl bg-[#0b5d56] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#084742] disabled:opacity-50"
                  >
                    Auto-Extract Details into Form
                  </button>
                  <Link
                    href="/sources"
                    className="text-xs font-semibold text-teal-900 underline"
                  >
                    How our social pipeline works →
                  </Link>
                </div>
              </div>

              {extractedSummary.length > 0 && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-3 flex flex-wrap gap-1.5 rounded-2xl bg-white p-3"
                >
                  <span className="text-xs font-bold text-emerald-900">
                    Auto-detected:
                  </span>
                  {extractedSummary.map((tag, i) => (
                    <span
                      key={i}
                      className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-950"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Structured Review & Submit Form */}
            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
            >
              <h2 className="text-sm font-extrabold text-slate-950">
                Step 2 — Verify Extracted Details & Submit
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="source-channel"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Social / Source Channel
                  </label>
                  <select
                    id="source-channel"
                    value={sourceChannel}
                    onChange={(e) => setSourceChannel(e.target.value as SourceChannel)}
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
                  >
                    <option value="instagram_caption">Instagram Post / Flyer</option>
                    <option value="facebook_post">Facebook Page / Community Group</option>
                    <option value="whatsapp_flyer">WhatsApp / Community Forward</option>
                    <option value="newsletter_email">Nonprofit Email Newsletter</option>
                    <option value="rss_ical_feed">County / Municipal Web Page</option>
                    <option value="manual_form">Direct Nonprofit Update</option>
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
                    <option value="health">Free Health</option>
                    <option value="legal">Legal Aid</option>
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
                  maxLength={200}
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
                    maxLength={100}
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
                    maxLength={250}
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
                    maxLength={40}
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
                    maxLength={200}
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
                    Official Post or Organization URL (https://)
                  </label>
                  <input
                    id="source-url"
                    name="sourceUrl"
                    type="url"
                    maxLength={500}
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    placeholder="https://..."
                    className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base sm:text-sm"
                  />
                </div>
              </div>

              {/* Pop-Up Event Auto-Expiration Block */}
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
                <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-xs font-bold text-amber-950">
                  <input
                    type="checkbox"
                    checked={isEvent}
                    onChange={(e) => setIsEvent(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Time-Limited Pop-Up Event (auto-expires from directory after end time)
                </label>

                {isEvent && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="event-starts"
                        className="block text-xs font-semibold text-amber-950"
                      >
                        Starts At
                      </label>
                      <input
                        id="event-starts"
                        type="datetime-local"
                        value={eventStartsAt}
                        onChange={(e) => setEventStartsAt(e.target.value)}
                        className="mt-1 block min-h-11 w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-base sm:text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="event-ends"
                        className="block text-xs font-semibold text-amber-950"
                      >
                        Auto-Expire After
                      </label>
                      <input
                        id="event-ends"
                        type="datetime-local"
                        required={isEvent}
                        value={eventEndsAt}
                        onChange={(e) => setEventEndsAt(e.target.value)}
                        className="mt-1 block min-h-11 w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-base sm:text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-3 rounded-2xl bg-slate-50 p-3.5">
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={isFree}
                    onChange={(e) => setIsFree(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  100% Free
                </label>
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={noIdRequired}
                    onChange={(e) => setNoIdRequired(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  No ID Needed
                </label>
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={walkIn}
                    onChange={(e) => setWalkIn(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Walk-In Welcome
                </label>
              </div>

              <fieldset className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                <legend className="px-1 text-xs font-semibold text-slate-800">
                  Languages Spoken On Site
                </legend>
                <div className="mt-1 flex flex-wrap gap-3">
                  {LANGUAGES.map((l) => (
                    <label
                      key={l.code}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-800"
                    >
                      <input
                        type="checkbox"
                        checked={languagesSpoken.includes(l.code)}
                        onChange={() => toggleSpokenLang(l.code)}
                        className="h-4 w-4 rounded"
                      />
                      <span>{l.nativeName}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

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
                    View Verifier Portal
                  </Link>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !rawCaption.trim()}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#0b5d56] px-4 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#084742] disabled:opacity-60"
              >
                {submitting ? "Posting..." : "Submit Verified Listing for Review"}
              </button>
            </form>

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
                        <div className="flex items-center gap-1.5">
                          {sub.is_event && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-950">
                              Pop-Up
                            </span>
                          )}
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
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {sub.city} · {sub.county} · {sub.category}
                        {sub.source_channel ? ` · ${sub.source_channel}` : ""}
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
