"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { APP_CONFIG, type CategoryCode } from "@/lib/config";
import { getBackend } from "@/lib/backend";

export default function SubmitResourcePage() {
  const [inputType, setInputType] = useState<
    "social_post" | "municipal_url" | "flyer_image" | "manual_entry"
  >("social_post");
  const [orgName, setOrgName] = useState("");
  const [category, setCategory] = useState<CategoryCode>("food");
  const [city, setCity] = useState("Detroit");
  const [county, setCounty] = useState("Wayne");
  const [sourceUrl, setSourceUrl] = useState("");
  const [rawText, setRawText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const backend = getBackend();
      const { error } = await backend.from("ingestion_submissions").insert({
        input_type: inputType,
        org_name: orgName.trim(),
        category,
        city: city.trim(),
        county,
        raw_text: rawText.trim(),
        source_url: sourceUrl.trim() || null,
        moderation_status: "pending",
      });

      if (error) {
        setErrorMessage(error.message || "Could not submit your community flyer.");
        return;
      }

      setStatusMessage(
        "Submitted anonymously to the Community Verifier queue! Sign in at /verify to review and approve it."
      );
      setOrgName("");
      setSourceUrl("");
      setRawText("");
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
    setSourceUrl("https://www.gcfb.org/get-help/");
    setRawText(
      "FREE fresh produce & halal pantry boxes this Saturday 10:00 AM – 1:00 PM at Joseph Campau Ave, Hamtramck. Walk-up & drive-up welcome. NO ID REQUIRED. Arabic, Bengali, Bosnian, and English volunteers on site."
    );
  }

  return (
    <div className="min-h-screen bg-[#fafaf8] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4 sm:px-6">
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
              href="/verify"
              className="inline-flex min-h-9 items-center rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Verifier Portal
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              Share a Local Flyer, Post, or County Link
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              No login needed. Submissions enter our Postgres RLS moderation queue for
              community verifiers before going live.
            </p>
          </div>
          <button
            type="button"
            onClick={fillSampleFlyer}
            className="inline-flex min-h-9 items-center rounded-lg border border-teal-700 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100"
          >
            Load Sample Metro Detroit Flyer
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="input-type"
                className="block text-xs font-semibold text-slate-700"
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
                className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="social_post">Nonprofit Social Post (IG / FB)</option>
                <option value="municipal_url">County / Municipal Web Page</option>
                <option value="flyer_image">Community Flyer Text</option>
                <option value="manual_entry">Direct Tip / Correction</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="submission-category"
                className="block text-xs font-semibold text-slate-700"
              >
                Need Category
              </label>
              <select
                id="submission-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryCode)}
                className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
              className="block text-xs font-semibold text-slate-700"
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
              className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="city-input"
                className="block text-xs font-semibold text-slate-700"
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
                className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="county-input"
                className="block text-xs font-semibold text-slate-700"
              >
                County
              </label>
              <select
                id="county-input"
                value={county}
                onChange={(e) => setCounty(e.target.value)}
                className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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

          <div>
            <label
              htmlFor="source-url"
              className="block text-xs font-semibold text-slate-700"
            >
              Official Source Link (optional)
            </label>
            <input
              id="source-url"
              name="sourceUrl"
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://..."
              className="mt-1 block min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="raw-text"
              className="block text-xs font-semibold text-slate-700"
            >
              Flyer Details, Hours, Address & Eligibility
            </label>
            <textarea
              id="raw-text"
              name="rawText"
              rows={5}
              required
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste the Instagram/Facebook caption, county announcement, hours, phone, and whether ID is required..."
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-red-900"
            >
              {errorMessage}
            </div>
          )}

          {statusMessage && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900"
            >
              {statusMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-teal-800 disabled:opacity-60"
          >
            {submitting ? "Submitting..." : "Submit for Community Verification"}
          </button>
        </form>
      </main>
    </div>
  );
}
