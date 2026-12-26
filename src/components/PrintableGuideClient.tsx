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
      <div className="no-print border-b border-slate-200 bg-white md:sticky md:top-0 md:z-30">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-900 hover:bg-slate-50 sm:min-h-9"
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

          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
            {LANGUAGES.map((opt) => (
              <button
                key={opt.code}
                type="button"
                lang={opt.code}
                aria-pressed={opt.code === lang}
                onClick={() => setLang(opt.code)}
                className={
                  opt.code === lang
                    ? "inline-flex min-h-9 shrink-0 items-center rounded-lg bg-[#0b5d56] px-2.5 text-xs font-medium text-white sm:min-h-8"
                    : "inline-flex min-h-9 shrink-0 items-center rounded-lg px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:min-h-8"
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
              className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 sm:min-h-9"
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
              className="inline-flex min-h-10 items-center rounded-lg bg-[#0b5d56] px-4 text-xs font-medium text-white hover:bg-[#084742] sm:min-h-9"
            >
              {strings.printChecklist} / PDF
            </button>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <header className="border-b border-slate-900 pb-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
              {APP_CONFIG.name} — {APP_CONFIG.regionLabel}
            </h1>
            <span className="text-xs font-medium tabular-nums text-slate-600">
              {totalShown} {strings.verifiedLabel}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">{strings.heroSubtitle}</p>
        </header>

        <section className="mt-4 rounded-lg border border-red-300 bg-red-50/50 p-3.5">
          <h2 className="text-sm font-semibold text-red-900">
            {strings.crisisUrgentHeading}
          </h2>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {strings.crisisContacts.map((c) => (
              <div key={c.id} className="text-xs">
                <strong className="font-semibold text-red-950">
                  <bdi dir="ltr">{c.label}</bdi>
                </strong>{" "}
                — <span className="text-slate-700">{c.desc}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-5">
          <h2 className="text-sm font-semibold text-slate-950">
            {strings.starterPathsTitle}
          </h2>
          <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
            {(bundle?.starter_paths ?? []).map((sp) => {
              const pt = pathTrMap[sp.id];
              return (
                <article
                  key={sp.id}
                  className="rounded-lg border border-slate-200 p-3"
                >
                  <h3 className="text-sm font-semibold text-slate-950">
                    {pt?.title ?? sp.slug}
                  </h3>
                  <ol className="mt-1.5 list-decimal space-y-1 ps-4 text-xs text-slate-700">
                    {(pt?.steps_json ?? []).map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </article>
              );
            })}
          </div>
        </section>

        <section className="mt-6 space-y-5">
          <h2 className="text-sm font-semibold text-slate-950">
            {strings.directoryTitle} ({totalShown})
          </h2>
          {countiesToShow.map(({ county, items }) => (
            <div key={county}>
              <h3 className="border-b border-slate-300 pb-1 text-sm font-semibold text-[#0b5d56]">
                {county} County ({items.length})
              </h3>
              <ul className="mt-2 divide-y divide-slate-200" role="list">
                {items.map((item) => {
                  const tr = resTrMap[item.id];
                  const safeSrc = safeExternalUrl(item.source_url);
                  return (
                    <li key={item.id} className="py-2 text-xs">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <strong className="font-semibold text-slate-950">
                          {tr?.title ?? item.org_name}
                        </strong>
                        <span className="break-all font-mono font-medium text-slate-900">
                          <bdi dir="ltr">{item.phone ?? safeSrc}</bdi>
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-700">
                        {item.is_confidential_location ? (
                          strings.confidentialNote
                        ) : (
                          <bdi dir="ltr">{item.address}</bdi>
                        )}
                      </p>
                      <div className="mt-0.5 flex flex-wrap gap-3 text-slate-600">
                        <span>{item.hours_summary}</span>
                        {item.no_id_required && (
                          <span className="font-medium text-slate-800">
                            {strings.noIdBadge}
                          </span>
                        )}
                      </div>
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
