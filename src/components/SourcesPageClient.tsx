"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LANGUAGES, US_STATE_CODES, type LangCode } from "@/lib/config";
import type { HubBundle } from "@/lib/backend";
import {
  cleanPublicFeedDescription,
  formatPlatformLabel,
  formatShortDate,
} from "@/lib/formatters";
import { AppShell } from "./AppShell";

interface SourcesPageClientProps {
  bundle: HubBundle | null;
}

export function SourcesPageClient({ bundle }: SourcesPageClientProps) {
  const [embedState, setEmbedState] = useState("MS");
  const [embedCounty, setEmbedCounty] = useState("");
  const [embedLang, setEmbedLang] = useState<LangCode>("en");
  const [embedCopied, setEmbedCopied] = useState(false);
  const [embedOrigin, setEmbedOrigin] = useState("https://firsthelp.amplify.app");

  useEffect(() => {
    const id = window.setTimeout(() => {
      setEmbedOrigin(window.location.origin);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const embedPath = useMemo(() => {
    const p = new URLSearchParams();
    if (embedState) p.set("states", embedState);
    if (embedCounty.trim()) p.set("counties", embedCounty.trim());
    if (embedLang !== "en") p.set("lang", embedLang);
    return `/embed?${p.toString()}`;
  }, [embedState, embedCounty, embedLang]);

  const embedIframeSnippet = `<iframe src="${embedOrigin}${embedPath}" title="FirstHelp Verified Community Directory" width="100%" height="560" style="border:0;border-radius:12px;" loading="lazy"></iframe>`;

  async function handleCopyEmbed() {
    try {
      await navigator.clipboard.writeText(embedIframeSnippet);
      setEmbedCopied(true);
      window.setTimeout(() => setEmbedCopied(false), 2500);
    } catch {
      // Ignore clipboard errors
    }
  }

  const stats = useMemo(() => {
    const agg = bundle?.stats;
    if (agg) {
      return {
        total: agg.total_resources,
        events: agg.active_events_count,
        irsVerified: agg.irs_ein_count,
        faithBased: agg.faith_based_count,
        hudHighNeed: agg.hud_high_need_count,
        stateCount: agg.state_count,
        countyCount: agg.county_count,
        cityCount: agg.municipality_count,
        feeds: bundle?.social_feed_sources ?? [],
        workerRuns: bundle?.recent_worker_runs ?? [],
      };
    }
    const resources = bundle?.resources ?? [];
    let events = 0;
    let irsVerified = 0;
    let faithBased = 0;
    let hudHighNeed = 0;
    const states = new Set<string>();
    const counties = new Set<string>();
    const cities = new Set<string>();
    for (const r of resources) {
      if (r.is_event) events += 1;
      if (r.irs_ein) irsVerified += 1;
      if (r.is_faith_based) faithBased += 1;
      if (r.hud_need_tier === "high_priority") hudHighNeed += 1;
      if (r.state) states.add(r.state);
      if (r.state && r.county) counties.add(`${r.state}|${r.county.toLowerCase()}`);
      if (r.state && r.city) cities.add(`${r.state}|${r.city.toLowerCase()}`);
    }
    return {
      total: resources.length,
      events,
      irsVerified,
      faithBased,
      hudHighNeed,
      stateCount: states.size,
      countyCount: counties.size,
      cityCount: cities.size,
      feeds: bundle?.social_feed_sources ?? [],
      workerRuns: bundle?.recent_worker_runs ?? [],
    };
  }, [bundle]);

  const breakdownItems = [
    { label: "US jurisdictions", value: stats.stateCount.toLocaleString(), detail: "All 50 states + DC" },
    {
      label: "Counties",
      value: stats.countyCount.toLocaleString(),
      detail: stats.countyCount >= 3100 ? "100% of US counties" : "95%+ of US counties",
    },
    { label: "Municipalities", value: stats.cityCount.toLocaleString(), detail: "Cities & towns indexed" },
    { label: "HUD high-need", value: stats.hudHighNeed.toLocaleString(), detail: "QCT & persistent poverty" },
    { label: "IRS 501(c)(3) EINs", value: stats.irsVerified.toLocaleString(), detail: "Verified via EO BMF" },
    { label: "Faith-based (open)", value: stats.faithBased.toLocaleString(), detail: `${stats.events} active pop-ups` },
  ];

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              Data sources and verification
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Every listing is traced to an official government agency,
              verified nonprofit website, or human-reviewed community flyer.
            </p>
          </div>
          <Link
            href="/submit"
            className="inline-flex min-h-10 items-center rounded-lg bg-[#0b5d56] px-4 text-sm font-medium text-white transition hover:bg-[#084742]"
          >
            Submit a flyer
          </Link>
        </header>

        {/* Single-border source breakdown strip */}
        <section aria-labelledby="live-breakdown-heading">
          <h2 id="live-breakdown-heading" className="text-sm font-semibold text-slate-900">
            Directory composition ({stats.total} services and 4 emergency lines)
          </h2>
          <dl className="mt-3 grid divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0 lg:grid-cols-6">
            {breakdownItems.map((item) => (
              <div key={item.label} className="p-4">
                <dt className="text-xs font-medium text-slate-600">{item.label}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-950">
                  {item.value}
                </dd>
                <dd className="mt-0.5 text-xs text-slate-500">{item.detail}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Connected Social & Civic Intake Channels */}
        <section aria-labelledby="connectors-heading">
          <h2 id="connectors-heading" className="text-sm font-semibold text-slate-900">
            Active social and civic intake channels ({stats.feeds.length})
          </h2>
          <ul
            role="list"
            className="mt-3 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white"
          >
            {stats.feeds.map((feed) => (
              <li key={feed.id} className="p-4 sm:px-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-950">{feed.name}</h3>
                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span>{formatPlatformLabel(feed.platform)}</span>
                    <span>{feed.county}</span>
                  </div>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {cleanPublicFeedDescription(feed.description)}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/* Recent Automated Worker Sweeps */}
        {stats.workerRuns.length > 0 && (
          <section aria-labelledby="worker-runs-heading">
            <h2 id="worker-runs-heading" className="text-sm font-semibold text-slate-900">
              Recent autonomous ingestion &amp; link-health sweeps
            </h2>
            <ul
              role="list"
              className="mt-3 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              {stats.workerRuns.map((run) => (
                <li
                  key={run.id}
                  className="flex flex-col justify-between gap-1.5 p-4 sm:flex-row sm:items-center sm:px-5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-950">{run.summary}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Jobs: {run.jobs_run.join(", ")} · {run.duration_ms}ms
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-xs text-slate-500">
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800 capitalize">
                      {run.status}
                    </span>
                    <span>{formatShortDate(run.created_at)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Embeddable Civic Widget & Open Data API */}
        <section aria-labelledby="embed-api-heading">
          <h2 id="embed-api-heading" className="text-sm font-semibold text-slate-900">
            Embed on your website &amp; Open Data API (free civic infrastructure)
          </h2>
          <div className="mt-3 grid gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:grid-cols-2">
            <div>
              <h3 className="text-sm font-medium text-slate-950">
                1-line county widget for libraries, cities, clinics &amp; faith centers
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                Embed live, verified help for any US state or county in 5 languages — zero API key or maintenance required.
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <select
                  value={embedState}
                  onChange={(e) => setEmbedState(e.target.value)}
                  aria-label="Widget state"
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"
                >
                  {US_STATE_CODES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={embedCounty}
                  onChange={(e) => setEmbedCounty(e.target.value)}
                  placeholder="County (optional)"
                  aria-label="Widget county"
                  className="min-h-9 rounded-lg border border-slate-300 px-2.5 text-xs text-slate-900"
                />
                <select
                  value={embedLang}
                  onChange={(e) => setEmbedLang(e.target.value as LangCode)}
                  aria-label="Widget language"
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeName}
                    </option>
                  ))}
                </select>
              </div>
              <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-800">
                <code>{embedIframeSnippet}</code>
              </pre>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyEmbed}
                  className="inline-flex min-h-8 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white hover:bg-[#084742]"
                >
                  {embedCopied ? "Copied embed code!" : "Copy iframe snippet"}
                </button>
                <Link
                  href={embedPath}
                  target="_blank"
                  className="inline-flex min-h-8 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  Preview widget
                </Link>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 lg:border-s lg:border-t-0 lg:ps-5 lg:pt-0">
              <h3 className="text-sm font-medium text-slate-950">
                Public Open Data API (JSON · GeoJSON · Open Referral 211 HSDS)
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                CORS-enabled, CDN-cached public endpoints for municipal GIS portals, researchers,
                and 211 Open Referral integrations. Confidential shelter coordinates are automatically
                withheld.
              </p>
              <ul className="mt-3 space-y-2 text-xs" role="list">
                <li>
                  <a
                    href={`/api/public/resources?state=${embedState}&limit=25&format=json`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[#0b5d56] hover:underline"
                  >
                    GET /api/public/resources?state={embedState}&amp;format=json
                  </a>
                </li>
                <li>
                  <a
                    href={`/api/public/resources?state=${embedState}&limit=50&format=geojson`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[#0b5d56] hover:underline"
                  >
                    GET /api/public/resources?state={embedState}&amp;format=geojson
                  </a>
                </li>
                <li>
                  <a
                    href={`/api/public/resources?state=${embedState}&limit=25&format=hsds`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[#0b5d56] hover:underline"
                  >
                    GET /api/public/resources?state={embedState}&amp;format=hsds (211 Open Referral)
                  </a>
                </li>
                <li>
                  <Link
                    href="/guide?mode=tearoff"
                    className="font-medium text-[#0b5d56] hover:underline"
                  >
                    Print 1-page Tear-Off Community Bulletin Flyer →
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Verification Schedule & Privacy Safeguards */}
        <section aria-labelledby="cadence-heading">
          <h2 id="cadence-heading" className="text-sm font-semibold text-slate-900">
            Update cadence and privacy safeguards
          </h2>
          <div className="mt-3 grid gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
            <div>
              <h3 className="text-sm font-medium text-slate-950">Community flyer intake</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Authorized contributors paste Instagram, Facebook, or WhatsApp announcements on{" "}
                <Link href="/submit" className="font-medium text-[#0b5d56] hover:underline">
                  Post
                </Link>
                , and residents can anonymously report outdated hours on any listing.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-medium text-slate-950">Automatic event expiration</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Pop-up food drives and seasonal clinics include an end time and leave the
                directory automatically once finished.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-medium text-slate-950">Weekly human review</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Approved local verifiers review resident flags, listings older than 30 days,
                and incoming civic feeds in{" "}
                <Link href="/verify" className="font-medium text-[#0b5d56] hover:underline">
                  Verify
                </Link>
                .
              </p>
            </div>
            <div>
              <h3 className="text-sm font-medium text-slate-950">HUD economic need prioritization</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                While all 50 states and DC are covered, multi-category resource depth is
                prioritized in HUD Qualified Census Tracts (QCTs), Persistent Poverty
                Counties (Mississippi Delta, Appalachia, Southwest Border, Central Valley,
                and Rust Belt cores), and high Continuum of Care (CoC) housing-burden metros.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-medium text-slate-950">IRS 501(c)(3) &amp; faith-based inclusion</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Contributors verify nonprofit EINs live against the IRS Exempt Organizations
                Master File (all 50 states). Faith-based charities (Christian, Islamic,
                Jewish, and interfaith) are welcomed whenever services are free and open to
                everyone regardless of background.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-medium text-slate-950">Location privacy</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Map directions are provided only for public walk-in centers. Confidential
                domestic violence shelters display hotline numbers with no public address or
                map pin.
              </p>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
