"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { LANGUAGES, US_STATE_CODES, type LangCode } from "@/lib/config";
import { getBackend, type HubBundle } from "@/lib/backend";
import { AppShell } from "./AppShell";

const ROLE_OPTIONS = [
  {
    id: "translator",
    label: "Translator / language reviewer",
    desc: "Review Arabic, Spanish, Bosnian, Bengali, or other local flyers.",
  },
  {
    id: "flyer_spotter",
    label: "Local flyer spotter / verifier",
    desc: "Confirm weekly pantry hours and share neighborhood pop-up drives.",
  },
  {
    id: "onsite_helper",
    label: "On-site food drive or clinic volunteer",
    desc: "Help greet neighbors and hand out groceries or info packets.",
  },
] as const;

interface VolunteerSignupClientProps {
  bundle: HubBundle | null;
}

export function VolunteerSignupClient({ bundle }: VolunteerSignupClientProps) {
  const searchParams = useSearchParams();
  const initialEventId = useMemo(() => {
    const raw = Number(searchParams.get("event"));
    return Number.isInteger(raw) && raw > 0 ? raw : null;
  }, [searchParams]);

  const linkedEvent = useMemo(() => {
    if (!initialEventId) return null;
    return (bundle?.resources ?? []).find((r) => r.id === initialEventId) ?? null;
  }, [bundle, initialEventId]);

  const [userId, setUserId] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [roles, setRoles] = useState<string[]>(
    initialEventId ? ["onsite_helper"] : ["flyer_spotter"]
  );
  const [languages, setLanguages] = useState<LangCode[]>(["en"]);
  const [stateCode, setStateCode] = useState<string>(linkedEvent?.state ?? "");
  const [countyInput, setCountyInput] = useState<string>(linkedEvent?.county ?? "");
  const [cities, setCities] = useState(linkedEvent?.city ?? "");
  const [availability, setAvailability] = useState<
    "weekdays" | "evenings" | "weekends" | "flexible"
  >("flexible");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  // Auto-fill if the volunteer already has an active session (never required!)
  useEffect(() => {
    let cancelled = false;
    async function hydrateSession() {
      try {
        const backend = getBackend();
        const { data } = await backend.auth.getSession();
        const sessionUser = data?.session?.user;
        if (!cancelled && sessionUser) {
          setUserId(sessionUser.id);
          if (sessionUser.name) setFullName((prev) => prev || sessionUser.name || "");
          if (sessionUser.email) setEmail((prev) => prev || sessionUser.email || "");
        }
      } catch {
        // Optional autofill only
      }
    }
    hydrateSession();
    return () => {
      cancelled = true;
    };
  }, []);

  function toggleValue<T extends string>(list: T[], val: T, setter: (next: T[]) => void) {
    if (list.includes(val)) {
      if (list.length > 1) setter(list.filter((x) => x !== val));
    } else {
      setter([...list, val]);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const backend = getBackend();
      const coverageList = [
        countyInput.trim() ? `${countyInput.trim()}${stateCode ? `, ${stateCode}` : ""}` : "",
        !countyInput.trim() && stateCode ? stateCode : "",
      ].filter(Boolean);

      const { error } = await backend.from("volunteer_signups").insert({
        user_id: userId,
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        roles,
        languages,
        counties: coverageList.length > 0 ? coverageList : ["National"],
        cities: cities.trim(),
        availability,
        resource_id: linkedEvent?.id ?? null,
        notes: notes.trim(),
        status: "new",
      });

      if (error) {
        setErrorMsg(error.message || "Could not save your volunteer sign-up.");
        return;
      }

      setSubmitted(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unexpected error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
        <header className="border-b border-slate-200 pb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            Volunteer &amp; translate
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Help keep local hours accurate, translate neighborhood flyers, or
            support weekly pop-up drives. No account needed to sign up.
          </p>
        </header>

        {linkedEvent && (
          <div className="mt-5 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-950">
            <span className="font-semibold">Volunteering for:</span> {linkedEvent.org_name} (
            {linkedEvent.city}) — {linkedEvent.hours_summary}
          </div>
        )}

        {submitted ? (
          <section className="mt-6 rounded-xl border border-emerald-200 bg-white p-6">
            <h2 className="text-base font-semibold text-slate-950">
              Thank you for signing up
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Your details have been saved privately for our local
              coordinators. We never share volunteer contact information publicly.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/"
                className="inline-flex min-h-10 items-center rounded-lg bg-[#0b5d56] px-4 text-sm font-medium text-white hover:bg-[#084742]"
              >
                Back to directory
              </Link>
              <Link
                href="/submit"
                className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                Post a community flyer
              </Link>
            </div>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="mt-6 space-y-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="vol-name" className="block text-sm font-medium text-slate-800">
                  Full name
                </label>
                <input
                  id="vol-name"
                  type="text"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={120}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nadia Mansour"
                  className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
                />
              </div>

              <div>
                <label htmlFor="vol-email" className="block text-sm font-medium text-slate-800">
                  Email
                </label>
                <input
                  id="vol-email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={200}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.org"
                  className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="vol-phone" className="block text-sm font-medium text-slate-800">
                  Phone or WhatsApp (optional)
                </label>
                <input
                  id="vol-phone"
                  type="tel"
                  autoComplete="tel"
                  maxLength={40}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(313) 555-0192"
                  className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="vol-availability"
                  className="block text-sm font-medium text-slate-800"
                >
                  Availability
                </label>
                <select
                  id="vol-availability"
                  value={availability}
                  onChange={(e) =>
                    setAvailability(
                      e.target.value as "weekdays" | "evenings" | "weekends" | "flexible"
                    )
                  }
                  className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm"
                >
                  <option value="flexible">Flexible</option>
                  <option value="weekends">Weekends</option>
                  <option value="evenings">Weekday evenings</option>
                  <option value="weekdays">Weekdays</option>
                </select>
              </div>
            </div>

            <fieldset className="border-t border-slate-100 pt-4">
              <legend className="text-sm font-medium text-slate-900">
                How would you like to help?
              </legend>
              <div className="mt-2 space-y-2">
                {ROLE_OPTIONS.map((role) => (
                  <label
                    key={role.id}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={roles.includes(role.id)}
                      onChange={() => toggleValue(roles, role.id, setRoles)}
                      className="mt-0.5 h-4 w-4 rounded"
                    />
                    <span>
                      <span className="block text-sm font-medium text-slate-900">
                        {role.label}
                      </span>
                      <span className="block text-xs text-slate-600">{role.desc}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <fieldset>
                <legend className="text-sm font-medium text-slate-900">
                  Languages you speak
                </legend>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                  {LANGUAGES.map((l) => (
                    <label
                      key={l.code}
                      className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 text-sm text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={languages.includes(l.code)}
                        onChange={() => toggleValue(languages, l.code, setLanguages)}
                        className="h-4 w-4 rounded"
                      />
                      <span>{l.nativeName}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div>
                <label htmlFor="vol-state" className="block text-sm font-medium text-slate-900">
                  State &amp; county you can cover
                </label>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  <select
                    id="vol-state"
                    value={stateCode}
                    onChange={(e) => setStateCode(e.target.value)}
                    aria-label="State"
                    className="min-h-11 rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-900"
                  >
                    <option value="">Any state</option>
                    {US_STATE_CODES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    maxLength={120}
                    value={countyInput}
                    onChange={(e) => setCountyInput(e.target.value)}
                    placeholder="County (e.g. Hinds, Harris, Cook)"
                    aria-label="County"
                    className="col-span-2 min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="vol-cities" className="block text-sm font-medium text-slate-800">
                Cities, towns, or ZIP codes (optional)
              </label>
              <input
                id="vol-cities"
                type="text"
                maxLength={200}
                value={cities}
                onChange={(e) => setCities(e.target.value)}
                placeholder="Jackson, Houston, Fresno, Dearborn, or ZIP codes..."
                className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="vol-notes" className="block text-sm font-medium text-slate-800">
                Additional languages or notes (optional)
              </label>
              <textarea
                id="vol-notes"
                rows={3}
                maxLength={600}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Other languages (Urdu, Chaldean, French), local nonprofit affiliation, or preferred days..."
                className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
              />
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
              >
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <p className="text-xs text-slate-500">
                Private: visible only to verified local coordinators.
              </p>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#0b5d56] px-5 text-sm font-medium text-white transition hover:bg-[#084742] disabled:opacity-60 sm:w-auto"
              >
                {busy ? "Saving..." : "Join as a volunteer"}
              </button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
