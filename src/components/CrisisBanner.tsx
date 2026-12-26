"use client";

import { useState } from "react";
import type { UIStrings } from "@/lib/i18n";

interface CrisisBannerProps {
  elevated: boolean;
  strings: UIStrings;
}

export function CrisisBanner({ elevated, strings }: CrisisBannerProps) {
  const [expanded, setExpanded] = useState(false);
  const showAll = elevated || expanded;

  return (
    <aside
      aria-label={strings.crisisUrgentHeading}
      className={
        elevated
          ? "border-b border-red-300 bg-red-50 text-red-950"
          : "border-b border-amber-200/80 bg-amber-50/70 text-slate-900"
      }
    >
      <div role="alert" className="sr-only">
        {elevated ? `${strings.crisisUrgentHeading}. ${strings.crisisSubtext}` : ""}
      </div>

      <div className="mx-auto max-w-6xl px-4 py-1.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p
            className={
              elevated
                ? "text-xs font-semibold text-red-900 sm:text-sm"
                : "text-xs font-medium text-amber-950 sm:text-sm"
            }
          >
            {elevated ? strings.crisisUrgentHeading : strings.crisisHeading}
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            {!showAll ? (
              <>
                <a
                  href="tel:911"
                  className="inline-flex min-h-10 items-center rounded-lg bg-red-700 px-3 text-xs font-semibold text-white transition hover:bg-red-800 sm:min-h-8"
                >
                  <bdi dir="ltr">911</bdi>
                </a>
                <a
                  href="tel:988"
                  className="inline-flex min-h-10 items-center rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-slate-900 transition hover:bg-amber-100/70 sm:min-h-8"
                >
                  {strings.crisis988Short}
                </a>
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls="crisis-hotlines-list"
                  onClick={() => setExpanded(true)}
                  className="inline-flex min-h-10 items-center rounded-lg px-2.5 text-xs font-medium text-amber-950 underline underline-offset-2 hover:bg-amber-100/60 sm:min-h-8"
                >
                  {strings.crisisMoreLines}
                </button>
              </>
            ) : (
              !elevated && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls="crisis-hotlines-list"
                  onClick={() => setExpanded(false)}
                  className="inline-flex min-h-10 items-center rounded-lg px-2.5 text-xs font-medium text-amber-950 underline underline-offset-2 hover:bg-amber-100/60 sm:min-h-8"
                >
                  {strings.crisisHideLines}
                </button>
              )
            )}
          </div>
        </div>

        {showAll && (
          <div id="crisis-hotlines-list" className="mt-2 pb-1">
            <p className="text-xs text-slate-700">{strings.crisisSubtext}</p>
            <ul
              className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
              role="list"
            >
              {strings.crisisContacts.map((contact) => (
                <li key={contact.id}>
                  <a
                    href={`tel:${contact.tel}`}
                    className={
                      elevated
                        ? "flex min-h-11 flex-col justify-center rounded-lg bg-red-700 px-3 py-2 text-white transition hover:bg-red-800"
                        : "flex min-h-11 flex-col justify-center rounded-lg border border-amber-200 bg-white px-3 py-2 text-slate-900 transition hover:bg-amber-50"
                    }
                  >
                    <span className="text-xs font-semibold">
                      <bdi dir="ltr">{contact.label}</bdi>
                    </span>
                    <span
                      className={
                        elevated
                          ? "text-xs text-red-100"
                          : "text-xs text-slate-600"
                      }
                    >
                      {contact.desc}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </aside>
  );
}
