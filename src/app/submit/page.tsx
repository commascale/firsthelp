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
import { screenSubmissionContent } from "@/lib/autoModerator";
import type { IrsLookupMatch } from "@/app/api/nonprofits/irs-lookup/route";
import {
  formatModerationStatus,
  formatSourceChannel,
} from "@/lib/formatters";
import { isValidHttpUrl } from "@/lib/urlSafety";
import { AppShell } from "@/components/AppShell";
import { AuthGateCard, type AuthenticatedUser } from "@/components/AuthGateCard";

const SAMPLE_SOCIAL_CAPTIONS = [
  {
    id: "ig-jackson",
    label: "Instagram food drive (MS)",
    channel: "instagram_caption" as SourceChannel,
    caption:
      "Jackson Community Saturday Mobile Pantry (Demo) — FREE fresh produce & pantry boxes this Saturday 9:00 AM – 1:00 PM at 440 W Beatty St, Jackson, MS 39201. Walk-up & drive-up welcome! NO ID REQUIRED. Call (601) 353-7286 or visit https://www.msfoodnet.org/ — English & Spanish volunteers on site.",
  },
  {
    id: "fb-charleston",
    label: "Facebook Narcan clinic (WV)",
    channel: "facebook_post" as SourceChannel,
    caption:
      "Kanawha Peer Recovery & Free Narcan Walk-In (Demo) — Pop-up clinic Thursday 2:00 PM - 6:00 PM at 1018 Kanawha Blvd E, Charleston, WV 25301. Free anonymous Narcan nasal spray kits and recovery coaching. No ID needed, walk-in welcome. Call (304) 348-8000 or https://helpandhopewv.org/ — confidential support.",
  },
  {
    id: "wa-houston",
    label: "WhatsApp ESL & newcomer help (TX)",
    channel: "whatsapp_flyer" as SourceChannel,
    caption:
      "East End Evening ESL & Newcomer Help Desk (Demo) — Free beginner English circle & school enrollment help Tuesday 5:30 PM – 7:30 PM at 535 Portwall St, Houston, TX 77029. Walk-in, no ID needed. Arabic, Spanish & English volunteers. Call (713) 223-3700 · https://www.houstonfoodbank.org/",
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
  const [city, setCity] = useState("");
  const [county, setCounty] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [hoursSummary, setHoursSummary] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [isFree, setIsFree] = useState(true);
  const [noIdRequired, setNoIdRequired] = useState(true);
  const [walkIn, setWalkIn] = useState(true);
  const [isFaithBased, setIsFaithBased] = useState(false);
  const [irsEin, setIrsEin] = useState("");
  const [irsNteeCode, setIrsNteeCode] = useState("");
  const [irsQuery, setIrsQuery] = useState("");
  const [irsState, setIrsState] = useState("");
  const [irsBusy, setIrsBusy] = useState(false);
  const [irsResults, setIrsResults] = useState<IrsLookupMatch[]>([]);
  const [irsNote, setIrsNote] = useState<string | null>(null);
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
        "id, submitted_by, input_type, source_channel, org_name, category, city, county, state, address, phone, hours_summary, is_free, no_id_required, walk_in, is_event, event_starts_at, event_ends_at, languages_spoken, raw_text, source_url, moderation_status, published_resource_id, created_at"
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

  async function handleIrsSearch() {
    const q = (irsQuery.trim() || orgName.trim());
    if (q.length < 2) {
      setIrsNote("Enter an organization name (2+ characters) to search the IRS 501(c)(3) registry.");
      return;
    }
    setIrsBusy(true);
    setIrsNote(null);
    try {
      const params = new URLSearchParams({ q });
      if (irsState.trim().length === 2) params.set("state", irsState.trim().toUpperCase());
      const res = await fetch(`/api/nonprofits/irs-lookup?${params.toString()}`);
      const data = (await res.json().catch(() => ({}))) as {
        results?: IrsLookupMatch[];
        error?: string;
      };
      if (!res.ok) {
        setIrsNote(data.error || "Could not reach IRS nonprofit registry.");
        setIrsResults([]);
        return;
      }
      const list = data.results ?? [];
      setIrsResults(list);
      if (list.length === 0) {
        setIrsNote("No 501(c)(3) matches found — try a shorter legal name or clear the state filter.");
      }
    } catch {
      setIrsNote("IRS lookup failed. You can still enter details manually.");
    } finally {
      setIrsBusy(false);
    }
  }

  function applyIrsMatch(match: IrsLookupMatch) {
    setOrgName(match.name);
    if (match.city) setCity(match.city);
    if (match.state) setStateCode(match.state);
    setCategory(match.suggestedCategory);
    setIrsEin(match.ein);
    setIrsNteeCode(match.nteeCode ?? "");
    setIsFaithBased(match.isFaithBased);
    setIrsResults([]);
    setIrsNote(`Verified IRS 501(c)(3) EIN ${match.ein} attached.`);
  }

  function runCaptionAutoExtract(captionInput: string) {
    if (!captionInput.trim()) return;
    const parsed = parseSocialCaption(captionInput);
    setOrgName(parsed.orgName);
    setCategory(parsed.category);
    if (parsed.city) setCity(parsed.city);
    if (parsed.county) setCounty(parsed.county);
    if (parsed.state) setStateCode(parsed.state);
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
      setErrorMessage("Enter a valid https:// or http:// link.");
      return;
    }

    if (isEvent && eventStartsAt && eventEndsAt) {
      if (new Date(eventEndsAt) <= new Date(eventStartsAt)) {
        setErrorMessage("End time must be after start time.");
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

    const screening = screenSubmissionContent({
      orgName: orgName.trim(),
      rawText: rawCaption.trim(),
      address: address.trim(),
      sourceUrl: sourceUrl.trim(),
      phone: phone.trim(),
      category,
    });

    if (screening.verdict === "quarantined") {
      setErrorMessage(
        `Submission blocked by automated safety screening: ${screening.signals.join("; ")}. Community resources must be free and safe.`
      );
      return;
    }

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
        county: county.trim() || "Regional",
        state: stateCode.trim().toUpperCase().slice(0, 2) || "MI",
        address: address.trim() || `${city.trim()}, ${stateCode.trim().toUpperCase().slice(0, 2) || "MI"}`,
        phone: phone.trim() || null,
        hours_summary: hoursSummary.trim() || "Check official source for hours",
        is_free: isFree,
        no_id_required: noIdRequired,
        walk_in: walkIn,
        is_faith_based: isFaithBased,
        irs_ein: /^[0-9]{2}-[0-9]{7}$/.test(irsEin.trim()) ? irsEin.trim() : null,
        irs_ntee_code: irsNteeCode.trim() || null,
        is_event: isEvent,
        event_starts_at: isEvent && eventStartsAt ? new Date(eventStartsAt).toISOString() : null,
        event_ends_at: isEvent && eventEndsAt ? new Date(eventEndsAt).toISOString() : null,
        languages_spoken: languagesSpoken,
        raw_text: rawCaption.trim(),
        source_url: sourceUrl.trim() || null,
        auto_mod_score: screening.score,
        auto_mod_verdict: screening.verdict,
        auto_mod_signals: screening.signals,
        moderation_status: "pending",
      });

      if (error) {
        setErrorMessage(error.message || "Could not submit your listing.");
        return;
      }

      setStatusMessage(
        isEvent
          ? "Pop-up event sent for review. Once approved, it will expire automatically after its end time."
          : "Listing sent for review. Once approved by a verifier, it appears in the directory."
      );
      setOrgName("");
      setAddress("");
      setPhone("");
      setHoursSummary("");
      setSourceUrl("");
      setRawCaption("");
      setExtractedSummary([]);
      setIsEvent(false);
      setIsFaithBased(false);
      setIrsEin("");
      setIrsNteeCode("");
      setIrsNote(null);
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
      <div className={user ? "mx-auto max-w-3xl" : "mx-auto max-w-md"}>
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              Post a community resource
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Share a social flyer, pop-up drive, or local service for verifier review.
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
              title="Sign in to contribute"
              subtitle="Sign in or create a free contributor account to submit flyers and updates."
              onAuthenticated={async (authUser, prof) => {
                setUser(authUser);
                setProfile(prof);
                await loadMySubmissions(authUser.id);
              }}
            />
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            {/* Single unified submission card — no nested tinted boxes */}
            <form
              onSubmit={handleSubmit}
              className="space-y-6 rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
            >
              {/* Flyer paste + auto-fill */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="raw-caption-box"
                    className="text-sm font-semibold text-slate-950"
                  >
                    Paste flyer or social post
                  </label>
                  <span className="text-xs text-slate-500">
                    Signed in as {profile?.display_name ?? user.email}
                  </span>
                </div>

                <textarea
                  id="raw-caption-box"
                  rows={4}
                  maxLength={4000}
                  value={rawCaption}
                  onChange={(e) => setRawCaption(e.target.value)}
                  placeholder="Paste an Instagram caption, Facebook post, or WhatsApp flyer to auto-fill the form below..."
                  className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-slate-500">Examples:</span>
                    {SAMPLE_SOCIAL_CAPTIONS.map((sample) => (
                      <button
                        key={sample.id}
                        type="button"
                        onClick={() => {
                          setSourceChannel(sample.channel);
                          setRawCaption(sample.caption);
                          runCaptionAutoExtract(sample.caption);
                        }}
                        className="inline-flex min-h-8 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => runCaptionAutoExtract(rawCaption)}
                    disabled={!rawCaption.trim()}
                    className="inline-flex min-h-9 items-center rounded-lg border border-[#0b5d56]/30 bg-teal-50/80 px-3 text-xs font-semibold text-[#0b5d56] transition hover:bg-teal-100 disabled:opacity-50"
                  >
                    Auto-fill fields
                  </button>
                </div>

                {extractedSummary.length > 0 && (
                  <p role="status" aria-live="polite" className="text-xs text-emerald-800">
                    Detected: {extractedSummary.join(", ")}
                  </p>
                )}
              </div>

              {/* Live 50-State IRS 501(c)(3) Nonprofit Lookup */}
              <div className="space-y-2.5 border-t border-slate-200 pt-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <label
                    htmlFor="irs-lookup-input"
                    className="text-sm font-semibold text-slate-950"
                  >
                    Verify via IRS 501(c)(3) registry (all 50 states)
                  </label>
                  <span className="text-xs text-slate-500">Optional — attaches official EIN</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="irs-lookup-input"
                    type="search"
                    value={irsQuery}
                    onChange={(e) => setIrsQuery(e.target.value)}
                    placeholder="Search any US charity (e.g., Greater Chicago Food, Zaman, Bowery Mission)..."
                    className="min-h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  />
                  <input
                    type="text"
                    maxLength={2}
                    value={irsState}
                    onChange={(e) => setIrsState(e.target.value.toUpperCase())}
                    placeholder="State (NY)"
                    aria-label="Optional 2-letter state code for IRS search"
                    className="min-h-10 w-24 rounded-lg border border-slate-300 bg-white px-3 text-sm uppercase"
                  />
                  <button
                    type="button"
                    disabled={irsBusy}
                    onClick={handleIrsSearch}
                    className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {irsBusy ? "Searching IRS..." : "Search IRS"}
                  </button>
                </div>

                {irsNote && <p className="text-xs text-emerald-800">{irsNote}</p>}

                {irsResults.length > 0 && (
                  <ul
                    role="list"
                    className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-slate-50/50"
                  >
                    {irsResults.map((m) => (
                      <li
                        key={m.ein}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-950">{m.name}</p>
                          <p className="text-slate-500">
                            {m.city}, {m.state} · EIN {m.ein}
                            {m.nteeCode ? ` · NTEE ${m.nteeCode}` : ""}
                            {m.isFaithBased ? " · Faith-based" : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => applyIrsMatch(m)}
                          className="inline-flex min-h-8 items-center rounded-md bg-[#0b5d56] px-2.5 text-xs font-medium text-white hover:bg-[#084742]"
                        >
                          Use org
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Listing details */}
              <div className="space-y-4 border-t border-slate-200 pt-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="source-channel"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Source
                    </label>
                    <select
                      id="source-channel"
                      value={sourceChannel}
                      onChange={(e) => setSourceChannel(e.target.value as SourceChannel)}
                      className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
                    >
                      <option value="instagram_caption">Instagram</option>
                      <option value="facebook_post">Facebook</option>
                      <option value="whatsapp_flyer">WhatsApp</option>
                      <option value="newsletter_email">Email newsletter</option>
                      <option value="rss_ical_feed">County or city page</option>
                      <option value="manual_form">Direct organization update</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="submission-category"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Category
                    </label>
                    <select
                      id="submission-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as CategoryCode)}
                      className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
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
                    className="block text-sm font-medium text-slate-800"
                  >
                    Organization or event name
                  </label>
                  <input
                    id="org-name"
                    name="orgName"
                    type="text"
                    maxLength={200}
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="Neighborhood Saturday Food Pantry"
                    className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="city-input"
                      className="block text-sm font-medium text-slate-800"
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
                      className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="county-input"
                      className="block text-sm font-medium text-slate-800"
                    >
                      County
                    </label>
                    <input
                      id="county-input"
                      name="county"
                      type="text"
                      list="known-counties"
                      maxLength={80}
                      required
                      value={county}
                      onChange={(e) => setCounty(e.target.value)}
                      placeholder="Wayne, Cook, Harris..."
                      className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
                    />
                    <datalist id="known-counties">
                      {APP_CONFIG.counties.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label
                      htmlFor="state-input"
                      className="block text-sm font-medium text-slate-800"
                    >
                      State
                    </label>
                    <input
                      id="state-input"
                      name="state"
                      type="text"
                      maxLength={2}
                      required
                      value={stateCode}
                      onChange={(e) => setStateCode(e.target.value.toUpperCase())}
                      placeholder="MI"
                      className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base uppercase sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="address-input"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Street address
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
                      className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="phone-input"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Phone (optional)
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
                      className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="hours-input"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Hours or schedule
                    </label>
                    <input
                      id="hours-input"
                      name="hoursSummary"
                      type="text"
                      maxLength={200}
                      value={hoursSummary}
                      onChange={(e) => setHoursSummary(e.target.value)}
                      placeholder="Sat 10 AM - 1 PM"
                      className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="source-url"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Source URL (optional)
                    </label>
                    <input
                      id="source-url"
                      name="sourceUrl"
                      type="url"
                      maxLength={500}
                      value={sourceUrl}
                      onChange={(e) => setSourceUrl(e.target.value)}
                      placeholder="https://..."
                      className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
                    />
                  </div>
                </div>

                {/* Access options & Pop-up event toggle */}
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap gap-x-5 gap-y-2">
                    <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm text-slate-800">
                      <input
                        type="checkbox"
                        checked={isFree}
                        onChange={(e) => setIsFree(e.target.checked)}
                        className="h-4 w-4 rounded"
                      />
                      Free service
                    </label>
                    <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm text-slate-800">
                      <input
                        type="checkbox"
                        checked={noIdRequired}
                        onChange={(e) => setNoIdRequired(e.target.checked)}
                        className="h-4 w-4 rounded"
                      />
                      No ID needed
                    </label>
                    <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm text-slate-800">
                      <input
                        type="checkbox"
                        checked={walkIn}
                        onChange={(e) => setWalkIn(e.target.checked)}
                        className="h-4 w-4 rounded"
                      />
                      Walk-in welcome
                    </label>
                    <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm text-slate-800">
                      <input
                        type="checkbox"
                        checked={isFaithBased}
                        onChange={(e) => setIsFaithBased(e.target.checked)}
                        className="h-4 w-4 rounded"
                      />
                      Faith-based (open to all)
                    </label>
                    <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm font-medium text-amber-900">
                      <input
                        type="checkbox"
                        checked={isEvent}
                        onChange={(e) => setIsEvent(e.target.checked)}
                        className="h-4 w-4 rounded"
                      />
                      Time-limited pop-up event
                    </label>
                  </div>

                  {isEvent && (
                    <div className="grid gap-4 pt-1 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="event-starts"
                          className="block text-sm font-medium text-slate-800"
                        >
                          Starts at
                        </label>
                        <input
                          id="event-starts"
                          type="datetime-local"
                          value={eventStartsAt}
                          onChange={(e) => setEventStartsAt(e.target.value)}
                          className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="event-ends"
                          className="block text-sm font-medium text-slate-800"
                        >
                          Auto-expire after
                        </label>
                        <input
                          id="event-ends"
                          type="datetime-local"
                          required={isEvent}
                          value={eventEndsAt}
                          onChange={(e) => setEventEndsAt(e.target.value)}
                          className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
                        />
                      </div>
                    </div>
                  )}

                  <fieldset className="pt-1">
                    <legend className="text-sm font-medium text-slate-800">
                      Languages spoken on site
                    </legend>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-2">
                      {LANGUAGES.map((l) => (
                        <label
                          key={l.code}
                          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-sm text-slate-700"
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
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
                >
                  {errorMessage}
                </div>
              )}

              {statusMessage && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900"
                >
                  {statusMessage}{" "}
                  <Link href="/verify" className="font-semibold underline">
                    View review queue
                  </Link>
                </div>
              )}

              <div className="flex items-center justify-end border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={submitting || !rawCaption.trim()}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#0b5d56] px-5 text-sm font-medium text-white transition hover:bg-[#084742] disabled:opacity-50 sm:w-auto"
                >
                  {submitting ? "Submitting..." : "Submit listing for review"}
                </button>
              </div>
            </form>

            {/* User's own submissions */}
            {mySubmissions.length > 0 && (
              <section aria-labelledby="my-posts-heading">
                <h2 id="my-posts-heading" className="text-sm font-semibold text-slate-900">
                  Your submissions ({mySubmissions.length})
                </h2>
                <ul
                  role="list"
                  className="mt-2.5 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white"
                >
                  {mySubmissions.map((sub) => (
                    <li key={sub.id} className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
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
                        {sub.is_event && <span className="text-amber-800">Pop-up event</span>}
                      </div>
                      <p className="mt-1.5 text-xs text-slate-700 line-clamp-2">
                        {sub.raw_text}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
