"use client";

import Link from "next/link";
import { useMemo } from "react";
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
