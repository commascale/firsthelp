"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { HubBundle } from "@/lib/backend";
import { AppShell } from "./AppShell";

interface SourcesPageClientProps {
  bundle: HubBundle | null;
}

export function SourcesPageClient({ bundle }: SourcesPageClientProps) {
  const stats = useMemo(() => {
    const resources = bundle?.resources ?? [];
    const byType = {
      nonprofit_site: 0,
      county: 0,
      municipal: 0,
      social_flyer: 0,
    };
    let events = 0;
    for (const r of resources) {
      if (r.source_type in byType) byType[r.source_type] += 1;
      if (r.is_event) events += 1;
    }
    return {
      total: resources.length,
      events,
      byType,
      feeds: bundle?.social_feed_sources ?? [],
    };
  }, [bundle]);

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-8">
        <section className="rounded-3xl bg-gradient-to-br from-[#0b5d56] to-slate-950 p-6 text-white shadow-md sm:p-8">
          <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-teal-100">
            Zero Hallucinations · Verified Civic Provenance
          </span>
          <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">
            Where Our Data Comes From & How Social Media Stays Trustworthy
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-teal-50/90">
            Every resource in our Metro Detroit directory traces back to an official
            government agency, verified nonprofit, or human-reviewed community social
            flyer — never an AI guess or a scraped closed profile.
          </p>
        </section>

        {/* Live Source Breakdown */}
        <section aria-labelledby="live-breakdown-heading">
          <h2
            id="live-breakdown-heading"
            className="text-lg font-extrabold text-slate-950"
          >
            Live Verified Breakdown ({stats.total} Services + 4 Federal Crisis Lines)
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-red-200 bg-red-50/60 p-4">
              <p className="text-xs font-bold text-red-900">Federal Crisis</p>
              <p className="mt-1 text-2xl font-extrabold text-red-950">4</p>
              <p className="text-xs text-red-800">911 · 988 · SAMHSA · DV</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-bold text-slate-700">Nonprofits (.org)</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-950">
                {stats.byType.nonprofit_site}
              </p>
              <p className="text-xs text-slate-600">Official org sites</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-bold text-slate-700">County Gov</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-950">
                {stats.byType.county}
              </p>
              <p className="text-xs text-slate-600">Wayne · Oakland · Macomb</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-bold text-slate-700">Municipal</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-950">
                {stats.byType.municipal}
              </p>
              <p className="text-xs text-slate-600">Libraries & city hubs</p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <p className="text-xs font-bold text-amber-900">Social / Pop-Ups</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-950">
                {stats.byType.social_flyer}
              </p>
              <p className="text-xs text-amber-800">{stats.events} auto-expiring</p>
            </div>
          </div>
        </section>

        {/* Active Sanctioned Social & Civic Connectors */}
        <section aria-labelledby="connectors-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="connectors-heading" className="text-lg font-extrabold text-slate-950">
              Sanctioned Social Media & Open Civic Feeds ({stats.feeds.length})
            </h2>
            <Link
              href="/submit"
              className="inline-flex min-h-10 items-center rounded-xl bg-[#0b5d56] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#084742]"
            >
              Submit a Social Flyer →
            </Link>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {stats.feeds.map((feed) => (
              <article
                key={feed.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white uppercase">
                    {feed.platform}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {feed.county}
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-bold text-slate-950">{feed.name}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {feed.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Refresh Cadence & Compliance */}
        <section
          aria-labelledby="cadence-heading"
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
        >
          <h2 id="cadence-heading" className="text-lg font-extrabold text-slate-950">
            Refresh Cadence & Compliance Guardrails
          </h2>
          <ul className="mt-3 space-y-2.5 text-sm text-slate-700">
            <li>
              <strong>Real-Time (Minutes):</strong> Authorized community contributors paste
              Instagram, Facebook, or WhatsApp flyers on <Link href="/submit" className="font-bold text-[#0b5d56] underline">/submit</Link> with instant deterministic field extraction, while residents can anonymously flag outdated hours on any card.
            </li>
            <li>
              <strong>Hourly Auto-Expiration:</strong> Pop-up food drives and seasonal clinics
              carry an explicit end timestamp and automatically drop out of the live directory
              at the SQL layer once finished.
            </li>
            <li>
              <strong>Weekly Freshness Radar:</strong> Admin-approved verifiers review
              resident flags, 30-day stale listings, and live Bluesky/RSS/Meta Partner syncs
              on <Link href="/verify" className="font-bold text-[#0b5d56] underline">/verify</Link>.
            </li>
            <li>
              <strong>Privacy & Platform Compliance:</strong> We never scrape locked user
              profiles or cache Google Maps Places data (Google Maps is used solely for 1-tap
              Directions links on public walk-in sites, and suppressed completely for
              confidential domestic violence shelters).
            </li>
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
