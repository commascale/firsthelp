"use client";

import { EMERGENCY_CONTACTS } from "@/lib/config";
import type { UIStrings } from "@/lib/i18n";

interface CrisisBannerProps {
  elevated: boolean;
  strings: UIStrings;
}

export function CrisisBanner({ elevated, strings }: CrisisBannerProps) {
  return (
    <aside
      aria-label={strings.crisisUrgentHeading}
      role={elevated ? "alert" : undefined}
      className={
        elevated
          ? "border-b-2 border-red-700 bg-red-50 text-red-950"
          : "border-b border-amber-200 bg-amber-50/90 text-slate-900"
      }
    >
      <div className="mx-auto max-w-6xl px-4 py-3 sm:px-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <p
              className={
                elevated
                  ? "text-sm font-bold text-red-900"
                  : "text-sm font-semibold text-amber-950"
              }
            >
              {elevated ? strings.crisisUrgentHeading : strings.crisisHeading}
            </p>
            <p className="text-xs text-slate-700">{strings.crisisSubtext}</p>
          </div>
          <ul className="flex flex-wrap items-center gap-2" role="list">
            {EMERGENCY_CONTACTS.map((contact) => (
              <li key={contact.id}>
                <a
                  href={`tel:${contact.tel}`}
                  className={
                    elevated
                      ? "inline-flex min-h-9 items-center rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-red-800"
                      : "inline-flex min-h-9 items-center rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 transition hover:bg-amber-100"
                  }
                >
                  {contact.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}
