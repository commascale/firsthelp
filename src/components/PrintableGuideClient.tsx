"use client";

import Link from "next/link";
import QRCode from "qrcode";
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
  initialSavedIds?: number[];
  initialCounties?: string[];
  initialCities?: string[];
  initialCategory?: string;
  initialMode?: "directory" | "plan" | "poster" | "tearoff";
}

export function PrintableGuideClient({
  initialBundle,
  initialLang = "en",
  initialSavedIds = [],
  initialCounties = [],
  initialCities = [],
  initialCategory = "",
  initialMode = "directory",
}: PrintableGuideClientProps) {
  const [lang, setLang] = useState<LangCode>(initialLang);
  const [mode, setMode] = useState<"directory" | "plan" | "poster" | "tearoff">(initialMode);
  const [countyFilter, setCountyFilter] = useState<string>(
    initialCounties.length === 1 ? initialCounties[0] : "all"
  );
  const [bundle, setBundle] = useState<HubBundle | null>(initialBundle);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [siteOrigin, setSiteOrigin] = useState("https://firsthelp.amplify.app");

  useEffect(() => {
    const id = window.setTimeout(() => {
      setSiteOrigin(window.location.origin);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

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

  useEffect(() => {
    if (!bundle || bundle.resources.length === 0) return;
    if (bundle.translations.some((t) => t.lang === lang)) return;
    let cancelled = false;
    async function loadLang() {
      try {
        const backend = getBackend();
        const { data } = await backend.rpc("get_hub_translations", { p_lang: lang });
        if (cancelled || !Array.isArray(data) || data.length === 0) return;
        setBundle((prev) => {
          if (!prev || prev.translations.some((t) => t.lang === lang)) return prev;
          return { ...prev, translations: [...prev.translations, ...data] };
        });
      } catch {
        // Fallback gracefully to English
      }
    }
    loadLang();
    return () => {
      cancelled = true;
    };
  }, [bundle, lang]);

  const targetShareUrl = useMemo(() => {
    const origin = siteOrigin;
    const params = new URLSearchParams();
    if (lang !== "en") params.set("lang", lang);
    if (countyFilter !== "all") params.set("counties", countyFilter);
    else if (initialCounties.length > 0) params.set("counties", initialCounties.join(","));
    if (initialCities.length > 0) params.set("cities", initialCities.join(","));
    if (initialCategory) params.set("cat", initialCategory);
    const qs = params.toString();
    return qs ? `${origin}/?${qs}` : `${origin}/`;
  }, [siteOrigin, lang, countyFilter, initialCounties, initialCities, initialCategory]);

  // Generate offline scannable QR code PNG data URL for the Neighborhood Bulletin Poster
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(targetShareUrl, {
      width: 260,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [targetShareUrl]);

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

  const savedSet = useMemo(() => new Set(initialSavedIds), [initialSavedIds]);

  const availableStates = useMemo(() => {
    const set = new Set<string>();
    for (const r of bundle?.resources ?? []) {
      if (r.state) set.add(r.state);
    }
    return Array.from(set).sort();
  }, [bundle]);

  const [stateFilter, setStateFilter] = useState<string>("all");

  const countiesToShow = useMemo(() => {
    let resources = bundle?.resources ?? [];
    if (mode === "plan" && savedSet.size > 0) {
      resources = resources.filter((r) => savedSet.has(r.id));
    } else if (initialCities.length > 0) {
      resources = resources.filter((r) => initialCities.includes(r.city));
    }
    if (stateFilter !== "all") {
      resources = resources.filter((r) => r.state === stateFilter);
    }
    if (countyFilter !== "all") {
      resources = resources.filter((r) => r.county === countyFilter);
    }

    const groups = new Map<string, { label: string; items: typeof resources }>();
    for (const r of resources) {
      const key = `${r.state}::${r.county}`;
      const existing = groups.get(key);
      if (existing) existing.items.push(r);
      else groups.set(key, { label: `${r.county} County, ${r.state}`, items: [r] });
    }
    return Array.from(groups.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [bundle, stateFilter, countyFilter, mode, savedSet, initialCities]);

  const totalShown = useMemo(
    () => countiesToShow.reduce((acc, g) => acc + g.items.length, 0),
    [countiesToShow]
  );

  const posterAreaTitle =
    initialCities.length > 0
      ? initialCities.join(", ")
      : countyFilter !== "all"
        ? `${countyFilter} County`
        : stateFilter !== "all"
          ? stateFilter
          : APP_CONFIG.regionLabel;

  return (
    <div dir={langMeta.dir} className="min-h-screen bg-white text-slate-950">
      <div className="no-print border-b border-slate-200 bg-white md:sticky md:top-0 md:z-30">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2">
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

            <div
              role="group"
              aria-label="Print layout mode"
              className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5"
            >
              {savedSet.size > 0 && (
                <button
                  type="button"
                  aria-pressed={mode === "plan"}
                  onClick={() => setMode("plan")}
                  className={
                    mode === "plan"
                      ? "min-h-8 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white"
                      : "min-h-8 rounded-md px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  }
                >
                  My Plan ({savedSet.size})
                </button>
              )}
              <button
                type="button"
                aria-pressed={mode === "directory"}
                onClick={() => setMode("directory")}
                className={
                  mode === "directory"
                    ? "min-h-8 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white"
                    : "min-h-8 rounded-md px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                }
              >
                Full Guide
              </button>
              <button
                type="button"
                aria-pressed={mode === "poster"}
                onClick={() => setMode("poster")}
                className={
                  mode === "poster"
                    ? "min-h-8 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white"
                    : "min-h-8 rounded-md px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                }
              >
                QR Poster
              </button>
              <button
                type="button"
                aria-pressed={mode === "tearoff"}
                onClick={() => setMode("tearoff")}
                className={
                  mode === "tearoff"
                    ? "min-h-8 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white"
                    : "min-h-8 rounded-md px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                }
              >
                Tear-Off Flyer
              </button>
            </div>
          </div>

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
            <label htmlFor="guide-state-filter" className="sr-only">
              State
            </label>
            <select
              id="guide-state-filter"
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setCountyFilter("all");
              }}
              className="min-h-10 rounded-lg border border-slate-300 bg-white py-1 ps-3 pe-7 text-xs font-medium text-slate-900 sm:min-h-9"
            >
              <option value="all">All States</option>
              {availableStates.map((st) => (
                <option key={st} value={st}>
                  {st}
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

      {/* Mode 1: 1-Page Printable Neighborhood QR Bulletin Poster */}
      {mode === "poster" ? (
        <main className="mx-auto max-w-3xl px-6 py-8">
          <div className="rounded-2xl border-2 border-slate-900 p-8 text-center">
            <p className="text-xs font-semibold tracking-wide text-[#0b5d56] uppercase">
              {APP_CONFIG.name} — {posterAreaTitle}
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
              {strings.heroTitle}
            </h1>
            <p className="mx-auto mt-2 max-w-xl text-sm text-slate-700">
              {strings.heroSubtitle}
            </p>

            {/* 5-Language Welcome Strip */}
            <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm font-medium text-slate-800">
              <span>English</span>
              <span dir="rtl">العربية</span>
              <span>Español</span>
              <span>Bosanski</span>
              <span>বাংলা</span>
            </div>

            {/* Scannable Offline QR Code */}
            <div className="mt-6 flex flex-col items-center">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt={`QR code linking to ${targetShareUrl}`}
                  width={220}
                  height={220}
                  className="rounded-xl border border-slate-300 bg-white p-2"
                />
              ) : (
                <div className="flex h-[220px] w-[220px] items-center justify-center rounded-xl border border-slate-300 text-xs text-slate-500">
                  Generating QR...
                </div>
              )}
              <p className="mt-2 text-xs font-medium text-slate-900">
                Scan with your phone camera — no app download or login needed
              </p>
              <p className="mt-0.5 break-all font-mono text-xs text-slate-500">
                <bdi dir="ltr">{targetShareUrl}</bdi>
              </p>
            </div>

            {/* 24/7 Emergency Lines */}
            <div className="mt-6 rounded-xl border border-red-300 bg-red-50/50 p-4 text-start">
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
            </div>

            {/* Top Verified Local Numbers for Bulletin Wall */}
            <div className="mt-6 text-start">
              <h2 className="border-b border-slate-300 pb-1 text-sm font-semibold text-slate-950">
                Key Local Help Numbers ({posterAreaTitle})
              </h2>
              <ul className="mt-2 divide-y divide-slate-200" role="list">
                {countiesToShow
                  .flatMap((g) => g.items)
                  .slice(0, 6)
                  .map((item) => {
                    const tr = resTrMap[item.id];
                    return (
                      <li key={item.id} className="flex items-baseline justify-between gap-3 py-1.5 text-xs">
                        <span className="font-medium text-slate-900">
                          {tr?.title ?? item.org_name} ({item.city})
                        </span>
                        <span className="shrink-0 font-mono font-semibold text-slate-950">
                          <bdi dir="ltr">{item.phone ?? safeExternalUrl(item.source_url)}</bdi>
                        </span>
                      </li>
                    );
                  })}
              </ul>
            </div>
          </div>
        </main>
      ) : mode === "tearoff" ? (
        /* Mode 4: Classic 1-Page Tear-Off Bulletin Flyer for Laundromats, Clinics & Bus Stops */
        <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
          <div className="overflow-hidden rounded-2xl border-2 border-slate-950 bg-white">
            <div className="p-6 text-center sm:p-8">
              <p className="text-xs font-bold uppercase tracking-widest text-[#0b5d56]">
                Free · Anonymous · No ID Required · 5 Languages
              </p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
                Need Free Food, Shelter, Clinic, or Legal Help?
              </h1>
              <p className="mt-1.5 text-sm text-slate-700">
                {posterAreaTitle} · English · العربية · Español · Bosanski · বাংলা
              </p>

              <div className="mt-5 flex flex-col items-center justify-center gap-5 sm:flex-row sm:text-start">
                {qrDataUrl && (
                  <div className="shrink-0 rounded-xl border-2 border-slate-900 p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrDataUrl}
                      alt="Scan QR code for live local help directory"
                      width={136}
                      height={136}
                    />
                  </div>
                )}
                <div className="space-y-1.5 text-xs text-slate-800">
                  <p className="text-sm font-bold text-slate-950">
                    Scan with any phone camera — or tear off a slip below
                  </p>
                  <p>
                    <strong>24/7 Urgent Help:</strong> Dial <strong>911</strong> (emergency) ·{" "}
                    <strong>988</strong> (crisis) · <strong>211</strong> (local referrals)
                  </p>
                  <p>
                    <strong>SAMHSA Addiction Helpline:</strong> 1-800-662-4357
                  </p>
                  <p>
                    <strong>Domestic Violence 24/7:</strong> 1-800-799-7233
                  </p>
                  <p className="pt-1 font-mono text-[11px] font-semibold text-[#0b5d56]">
                    {targetShareUrl}
                  </p>
                </div>
              </div>

              <div className="mt-5 border-t border-slate-200 pt-4 text-start">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  Verified Local Services ({posterAreaTitle})
                </h2>
                <ul className="mt-2 divide-y divide-slate-200" role="list">
                  {countiesToShow
                    .flatMap((g) => g.items)
                    .slice(0, 5)
                    .map((item) => {
                      const tr = resTrMap[item.id];
                      return (
                        <li key={item.id} className="flex items-baseline justify-between gap-3 py-1.5 text-xs">
                          <span className="font-medium text-slate-900">
                            {tr?.title ?? item.org_name} — {item.city}, {item.state}
                          </span>
                          <span className="shrink-0 font-mono font-bold text-slate-950">
                            <bdi dir="ltr">{item.phone ?? "Dial 211"}</bdi>
                          </span>
                        </li>
                      );
                    })}
                </ul>
              </div>
            </div>

            {/* Scissor-Cut Vertical Tear-Off Tabs */}
            <div className="border-t-2 border-dashed border-slate-900 bg-slate-50/50">
              <p className="no-print py-1 text-center text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                ✂ Cut along vertical dashed lines below for take-home slips
              </p>
              <div className="grid grid-cols-4 divide-x-2 divide-dashed divide-slate-900 sm:grid-cols-8">
                {Array.from({ length: 8 }).map((_, idx) => {
                  const sampleItem = countiesToShow.flatMap((g) => g.items)[idx % Math.max(1, totalShown)];
                  return (
                    <div
                      key={idx}
                      className="flex min-h-40 flex-col items-center justify-between px-1.5 py-3 text-center"
                    >
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#0b5d56]">
                        {APP_CONFIG.name}
                      </span>
                      <span className="text-[10px] font-semibold leading-tight text-slate-900">
                        Free Local Help (5 Langs)
                      </span>
                      <span className="font-mono text-[10px] font-bold text-slate-950">
                        {sampleItem?.phone ?? "Dial 211"}
                      </span>
                      <span className="text-[9px] font-medium text-slate-600">
                        988 Crisis · 211
                      </span>
                      <span className="break-all font-mono text-[8px] text-slate-700">
                        {targetShareUrl.replace(/^https?:\/\//, "").slice(0, 34)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </main>
      ) : (
        /* Mode 2 & 3: Full Directory or Personalized My Help Plan */
        <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
          <header className="flex items-start justify-between gap-4 border-b border-slate-900 pb-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h1 className="text-2xl font-semibold tracking-tight text-slate-950">
                  {mode === "plan"
                    ? `${APP_CONFIG.name} — My Help Plan`
                    : `${APP_CONFIG.name} — ${posterAreaTitle}`}
                </h1>
                <span className="text-xs font-medium tabular-nums text-slate-600">
                  {totalShown} {strings.verifiedLabel}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">{strings.heroSubtitle}</p>
            </div>
            {qrDataUrl && (
              <div className="shrink-0 rounded-lg border border-slate-200 bg-white p-1.5 text-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt="Scan to open live verified directory"
                  width={68}
                  height={68}
                  className="mx-auto"
                />
                <p className="mt-0.5 text-[9px] font-medium text-slate-600">Live updates</p>
              </div>
            )}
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

          {mode === "directory" && (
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
          )}

          <section className="mt-6 space-y-5">
            <h2 className="text-sm font-semibold text-slate-950">
              {mode === "plan" ? "Selected Services" : strings.directoryTitle} ({totalShown})
            </h2>
            {countiesToShow.map(({ label, items }) => (
              <div key={label}>
                <h3 className="border-b border-slate-300 pb-1 text-sm font-semibold text-[#0b5d56]">
                  {label} ({items.length})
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
      )}
    </div>
  );
}
