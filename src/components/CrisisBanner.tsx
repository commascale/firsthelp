"use client";

import { useState } from "react";
import { EMERGENCY_CONTACTS } from "@/lib/config";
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
      role={elevated ? "alert" : undefined}
      className={
        elevated
          ? "border-b-2 border-red-700 bg-red-50 text-red-950"
          : "border-b border-amber-200/90 bg-amber-50/90 text-slate-900"
      }
    >
      <div className="mx-auto max-w-6xl px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={
                elevated
                  ? "inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-red-600"
                  : "inline-block h-2 w-2 shrink-0 rounded-full bg-amber-600"
              }
            />
            <p
              className={
                elevated
                  ? "text-xs font-bold text-red-900 sm:text-sm"
                  : "text-xs font-semibold text-amber-950 sm:text-sm"
              }
            >
              {elevated ? strings.crisisUrgentHeading : strings.crisisHeading}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!showAll ? (
              <>
                <a
                  href="tel:911"
                  className="inline-flex min-h-9 items-center rounded-lg bg-red-700 px-3 py-1 text-xs font-bold text-white transition hover:bg-red-800"
                >
                  911
                </a>
                <a
                  href="tel:988"
                  className="inline-flex min-h-9 items-center rounded-lg border border-amber-300 bg-white px-3 py-1 text-xs font-bold text-slate-900 transition hover:bg-amber-100"
                >
                  988 Crisis
                </a>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpanded(true)}
                  className="inline-flex min-h-9 items-center rounded-lg px-2.5 py-1 text-xs font-semibold text-amber-950 underline underline-offset-2 hover:bg-amber-100"
                >
                  {strings.crisisMoreLines}
                </button>
              </>
            ) : (
              !elevated && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpanded(false)}
                  className="inline-flex min-h-9 items-center rounded-lg px-2.5 py-1 text-xs font-semibold text-amber-950 underline underline-offset-2 hover:bg-amber-100"
                >
                  {strings.crisisHideLines}
                </button>
              )
            )}
          </div>
        </div>

        {showAll && (
          <div className="mt-2.5">
            <p className="text-xs text-slate-700">{strings.crisisSubtext}</p>
            <ul
              className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"
              role="list"
            >
              {EMERGENCY_CONTACTS.map((contact) => (
                <li key={contact.id}>
                  <a
                    href={`tel:${contact.tel}`}
                    className={
                      elevated
                        ? "flex min-h-11 flex-col justify-center rounded-xl bg-red-700 px-3.5 py-2 text-white shadow-xs transition hover:bg-red-800"
                        : "flex min-h-11 flex-col justify-center rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-slate-900 transition hover:bg-amber-100"
                    }
                  >
                    <span className="text-xs font-bold">{contact.label}</span>
                    <span
                      className={
                        elevated
                          ? "text-[0.7rem] text-red-100"
                          : "text-[0.7rem] text-slate-600"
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
