"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { APP_CONFIG, LANGUAGES, type LangCode } from "@/lib/config";
import { UI_STRINGS } from "@/lib/i18n";
import {
  getBackend,
  type HubBundle,
  type ResourceTranslationRow,
  type StarterPathTranslationRow,
} from "@/lib/backend";
import { readCachedBundle, writeCachedBundle } from "@/lib/hubData";
import { safeExternalUrl } from "@/lib/urlSafety";

interface PrintableGuideClientProps {
  initialBundle: HubBundle | null;
  initialLang?: LangCode;
}

export function PrintableGuideClient({
  initialBundle,
  initialLang = "en",
}: PrintableGuideClientProps) {
  const [lang, setLang] = useState<LangCode>(initialLang);
  const [countyFilter, setCountyFilter] = useState<string>("all");
  const [bundle, setBundle] = useState<HubBundle | null>(initialBundle);

  const langMeta = useMemo(
    () => LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0],
    [lang]
  );
  const strings = UI_STRINGS[lang];

  useEffect(() => {
    document.documentElement.lang = langMeta.code;
    document.documentElement.dir = langMeta.dir;
    return () => {
      document.documentElement.lang = "en";
      document.documentElement.dir = "ltr";
    };
  }, [langMeta]);

  useEffect(() => {
    if (initialBundle) return;
    let cancelled = false;
    async function load() {
      const cached = readCachedBundle();
      if (cached) {
        setBundle(cached);
        return;
      }
      try {
        const backend = getBackend();
        const { data } = await backend.rpc("get_hub_bundle");
        if (!cancelled && data) {
          const fresh = data as HubBundle;
          setBundle(fresh);
          writeCachedBundle(fresh);
        }
      } catch {
        // Graceful empty state
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [initialBundle]);

  const resTrMap = useMemo(() => {
    const map: Record<number, ResourceTranslationRow> = {};
    for (const tr of bundle?.translations ?? []) {
      if (tr.lang === lang || (!map[tr.resource_id] && tr.lang === "en")) {
        map[tr.resource_id] = tr;
      }
    }
    return map;
  }, [bundle, lang]);

  const pathTrMap = useMemo(() => {
    const map: Record<number, StarterPathTranslationRow> = {};
    for (const pt of bundle?.starter_path_translations ?? []) {
      if (pt.lang === lang || (!map[pt.starter_path_id] && pt.lang === "en")) {
        map[pt.starter_path_id] = pt;
      }
    }
    return map;
  }, [bundle, lang]);

  const countiesToShow = useMemo(() => {
    const resources = bundle?.resources ?? [];
    const targetCounties =
      countyFilter === "all"
        ? APP_CONFIG.counties
        : APP_CONFIG.counties.filter((c) => c === countyFilter);
    return targetCounties.map((county) => ({
      county,
      items: resources.filter((r) => r.county === county),
    }));
  }, [bundle, countyFilter]);

  const totalShown = useMemo(
    () => countiesToShow.reduce((acc, g) => acc + g.items.length, 0),
    [countiesToShow]
  );

  return (
    <div dir={langMeta.dir} className="min-h-screen bg-white text-slate-950">
      {/* Screen-only toolbar — non-sticky on mobile so 320px viewports stay readable */}
      <div className="no-print border-b border-slate-200 bg-white md:sticky md:top-0 md:z-30">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2.5 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-900 hover:bg-slate-50"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="h-3.5 w-3.5 rtl:rotate-180"
              fill="currentColor"
            >
              <path
                fillRule="evenodd"
                d="M17 10a.75.75 0 0 1-.75.75H5.612l4.158 3.96a.75.75 0 1 1-1.04 1.08l-5.5-5.25a.75.75 0 0 1 0-1.08l5.5-5.25a.75.75 0 1 1 1.04 1.08L5.612 9.25H16.25A.75.75 0 0 1 17 10Z"
                clipRule="evenodd"
              />
            </svg>
            <span>{APP_CONFIG.name}</span>
          </Link>

          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
            {LANGUAGES.map((opt) => (
              <button
                key={opt.code}
                type="button"
                lang={opt.code}
                aria-pressed={opt.code === lang}
                onClick={() => setLang(opt.code)}
                className={
                  opt.code === lang
                    ? "min-h-10 shrink-0 rounded-full bg-[#0b5d56] px-3 py-1.5 text-xs font-bold text-white"
                    : "min-h-10 shrink-0 rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                }
              >
                {opt.nativeName}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="guide-county-filter" className="sr-only">
              {strings.allCounties}
            </label>
            <select
              id="guide-county-filter"
              value={countyFilter}
              onChange={(e) => setCountyFilter(e.target.value)}
              className="min-h-11 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-base font-semibold text-slate-900 sm:text-xs"
            >
              <option value="all">{strings.allCounties}</option>
              {APP_CONFIG.counties.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-11 items-center rounded-xl bg-[#0b5d56] px-4 py-2 text-xs font-bold text-white hover:bg-[#084742]"
            >
              {strings.printChecklist} / PDF
            </button>
          </div>
        </div>
      </div>

      {/* Printable Packet Body */}
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <header className="border-b-2 border-slate-900 pb-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-2xl font-extrabold text-slate-950">
              {APP_CONFIG.name} — {APP_CONFIG.regionLabel}
            </h1>
            <span className="text-xs font-semibold text-slate-600">
              {strings.tagline} ({totalShown})
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-700">{strings.heroSubtitle}</p>
        </header>

        {/* 24/7 Emergency Box */}
        <section className="mt-4 rounded-xl border-2 border-red-700 bg-red-50/70 p-3.5">
          <h2 className="text-sm font-extrabold text-red-900">
            {strings.crisisUrgentHeading}
          </h2>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {strings.crisisContacts.map((c) => (
              <div key={c.id} className="text-xs">
                <strong className="text-red-950">
                  <bdi dir="ltr">{c.label}</bdi>
                </strong>{" "}
                — <span className="text-slate-800">{c.desc}</span>
              </div>
            ))}
          </div>
        </section>

        {/* 4 Starter Path Checklists */}
        <section className="mt-5">
          <h2 className="text-base font-extrabold text-slate-950">
            {strings.starterPathsTitle}
          </h2>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
            {(bundle?.starter_paths ?? []).map((sp) => {
              const pt = pathTrMap[sp.id];
              return (
                <article
                  key={sp.id}
                  className="rounded-xl border border-slate-300 p-3"
                >
                  <h3 className="text-sm font-bold text-slate-950">
                    {pt?.title ?? sp.slug}
                  </h3>
                  <ol className="mt-1.5 list-decimal space-y-1 ps-4 text-xs text-slate-800">
                    {(pt?.steps_json ?? []).map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </article>
              );
            })}
          </div>
        </section>

        {/* ALL Verified Contacts by County (zero silent truncation!) */}
        <section className="mt-6 space-y-5">
          <h2 className="text-base font-extrabold text-slate-950">
            {strings.directoryTitle} ({totalShown})
          </h2>
          {countiesToShow.map(({ county, items }) => (
            <div key={county}>
              <h3 className="border-b border-slate-300 pb-1 text-sm font-extrabold text-[#0b5d56]">
                {county} ({items.length})
              </h3>
              <ul className="mt-2 divide-y divide-slate-200" role="list">
                {items.map((item) => {
                  const tr = resTrMap[item.id];
                  const safeSrc = safeExternalUrl(item.source_url);
                  return (
                    <li key={item.id} className="py-2 text-xs">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <strong className="text-slate-950">
                          {tr?.title ?? item.org_name}
                        </strong>
                        <span className="break-all font-mono font-bold text-slate-900">
                          <bdi dir="ltr">{item.phone ?? safeSrc}</bdi>
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-700">
                        {item.is_confidential_location ? (
                          strings.confidentialNote
                        ) : (
                          <bdi dir="ltr">{item.address}</bdi>
                        )}{" "}
                        · {item.hours_summary}
                        {item.no_id_required ? ` · [${strings.noIdBadge}]` : ""}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
