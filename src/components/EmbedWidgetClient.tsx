"use client";

import { useState } from "react";
import { APP_CONFIG, LANGUAGES, type LangCode } from "@/lib/config";
import { UI_STRINGS } from "@/lib/i18n";
import type { ResourceRow, ResourceTranslationRow } from "@/lib/backend";
import { speakResourceText, stopSpeaking } from "@/lib/speech";
import { mapsDirectionUrl, safeExternalUrl, safeTelHref } from "@/lib/urlSafety";

interface EmbedWidgetClientProps {
  resources: ResourceRow[];
  translations: ResourceTranslationRow[];
  totalCount: number;
  lang: LangCode;
  areaTitle: string;
  fullHubUrl: string;
}

export function EmbedWidgetClient({
  resources,
  translations,
  totalCount,
  lang,
  areaTitle,
  fullHubUrl,
}: EmbedWidgetClientProps) {
  const strings = UI_STRINGS[lang];
  const dir = LANGUAGES.find((l) => l.code === lang)?.dir ?? "ltr";
  const [speakingId, setSpeakingId] = useState<number | null>(null);

  const trMap = new Map<number, ResourceTranslationRow>();
  for (const t of translations) {
    if (t.lang === lang || !trMap.has(t.resource_id)) {
      trMap.set(t.resource_id, t);
    }
  }

  function handleListen(item: ResourceRow, tr?: ResourceTranslationRow) {
    if (speakingId === item.id) {
      stopSpeaking();
      setSpeakingId(null);
      return;
    }
    const text = [
      tr?.title ?? item.org_name,
      tr?.plain_summary ?? "",
      item.is_confidential_location ? strings.confidentialNote : item.address,
      item.phone ? `${strings.callAction}: ${item.phone}` : "",
      item.hours_summary,
    ]
      .filter(Boolean)
      .join(". ");
    setSpeakingId(item.id);
    speakResourceText(text, lang, () => setSpeakingId(null));
  }

  return (
    <div dir={dir} className="min-h-screen bg-[#f8f7f3] p-3 text-slate-900 sm:p-4">
      <div className="mx-auto max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#0b5d56] px-4 py-3 text-white">
          <div>
            <p className="text-sm font-semibold">
              {APP_CONFIG.name} · {areaTitle}
            </p>
            <p className="text-xs text-teal-100">
              {totalCount.toLocaleString()} verified free services · No ID or login needed
            </p>
          </div>
          <a
            href={fullHubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-8 items-center rounded-lg bg-white px-3 text-xs font-semibold text-[#0b5d56] hover:bg-teal-50"
          >
            Open full directory
          </a>
        </header>

        <div className="divide-y divide-slate-200">
          {resources.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-600">{strings.emptyState}</p>
          ) : (
            resources.map((item) => {
              const tr = trMap.get(item.id);
              const telHref = safeTelHref(item.phone);
              const safeSrc = safeExternalUrl(item.source_url);
              const isSpeaking = speakingId === item.id;

              return (
                <article key={item.id} className="p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-950">
                      {tr?.title ?? item.org_name}
                    </h2>
                    <span className="text-xs text-slate-500">
                      {item.city}, {item.state}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700">
                    {tr?.plain_summary ?? item.hours_summary}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-600">
                    {item.is_confidential_location ? strings.confidentialNote : item.address}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    {telHref && (
                      <a
                        href={telHref}
                        className="inline-flex min-h-8 items-center rounded-md bg-teal-50 px-2.5 text-xs font-semibold text-[#0b5d56] hover:bg-teal-100"
                      >
                        {strings.callAction}: <bdi dir="ltr" className="ms-1">{item.phone}</bdi>
                      </a>
                    )}
                    {!item.is_confidential_location && (
                      <a
                        href={mapsDirectionUrl(item.address, item.org_name)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-8 items-center rounded-md border border-slate-300 px-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        {strings.directionsAction}
                      </a>
                    )}
                    <a
                      href={safeSrc}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-8 items-center rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      {strings.officialSource}
                    </a>
                    <button
                      type="button"
                      onClick={() => handleListen(item, tr)}
                      className="inline-flex min-h-8 items-center rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    >
                      {isSpeaking ? strings.stopListeningAction : strings.listenAction}
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-600">
          <span>24/7 Urgent Help: 911 · 988 Crisis · 211</span>
          <a
            href={fullHubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-[#0b5d56] hover:underline"
          >
            Powered by {APP_CONFIG.name} (5 languages)
          </a>
        </footer>
      </div>
    </div>
  );
}
