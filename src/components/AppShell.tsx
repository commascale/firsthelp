"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_CONFIG, LANGUAGES, type LangCode } from "@/lib/config";
import { UI_STRINGS } from "@/lib/i18n";
import { clearCachedBundle } from "@/lib/hubData";
import { clearAreaPreference } from "@/lib/areaPreference";
import { clearHelpPlanIds } from "@/lib/helpPlan";
import { clearOfflinePack } from "@/lib/offlinePack";
import { stopSpeaking } from "@/lib/speech";

interface AppShellProps {
  lang?: LangCode;
  onLangChange?: (next: LangCode) => void;
  onMobileSearchTap?: () => void;
  topBanner?: React.ReactNode;
  fullBleedMain?: boolean;
  children: React.ReactNode;
}

export function AppShell({
  lang = "en",
  onLangChange,
  onMobileSearchTap,
  topBanner,
  fullBleedMain = false,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const strings = UI_STRINGS[lang];
  const dir = LANGUAGES.find((l) => l.code === lang)?.dir ?? "ltr";

  function handleQuickExit() {
    stopSpeaking();
    clearCachedBundle();
    clearAreaPreference();
    clearHelpPlanIds();
    clearOfflinePack();
    try {
      window.sessionStorage.clear();
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.controller?.postMessage({ type: "QUICK_EXIT_PURGE" });
      }
      if ("caches" in window) {
        caches.keys().then((keys) => keys.forEach((k) => caches.delete(k))).catch(() => {});
      }
    } catch {
      // Ignore storage errors
    }
    window.location.replace("https://www.weather.gov/");
  }

  const navItems = [
    { href: "/", label: strings.navHub },
    { href: "/volunteer", label: strings.navVolunteer },
    { href: "/sources", label: strings.navSources },
    { href: "/submit", label: strings.navSubmit },
    { href: "/verify", label: strings.navVerify },
  ];

  return (
    <div dir={dir} className="flex min-h-screen flex-col overflow-x-clip bg-[#f8f7f3] text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:rounded-lg focus:bg-[#0b5d56] focus:px-4 focus:py-2 text-sm font-medium text-white"
      >
        {strings.skipToContent}
      </a>

      {topBanner}

      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex h-14 items-center justify-between gap-3">
            <Link
              href="/"
              className="flex min-h-11 items-center gap-2.5 text-start"
            >
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0b5d56] text-xs font-bold tracking-tight text-white"
              >
                FH
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold tracking-tight text-slate-950 sm:text-base">
                  {APP_CONFIG.name}
                </span>
                <span className="hidden text-xs text-slate-500 sm:block">
                  {APP_CONFIG.regionLabel}
                </span>
              </span>
            </Link>

            <div className="flex items-center gap-2">
              <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
                {navItems.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={
                        active
                          ? "inline-flex h-9 items-center rounded-lg bg-teal-50 px-3 text-sm font-medium text-[#0b5d56]"
                          : "inline-flex h-9 items-center rounded-lg px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
                      }
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>

              <button
                type="button"
                onClick={handleQuickExit}
                className="inline-flex min-h-10 items-center rounded-lg border border-rose-200 bg-rose-50/70 px-3 text-xs font-medium text-rose-800 transition hover:bg-rose-100 sm:min-h-9"
              >
                {strings.quickExit}
              </button>
            </div>
          </div>

          {onLangChange && (
            <div
              role="group"
              aria-label="Language selector"
              className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 py-1.5"
            >
              {LANGUAGES.map((option) => {
                const active = option.code === lang;
                return (
                  <button
                    key={option.code}
                    type="button"
                    lang={option.code}
                    aria-pressed={active}
                    onClick={() => onLangChange(option.code)}
                    className={
                      active
                        ? "inline-flex min-h-9 shrink-0 items-center rounded-lg bg-[#0b5d56] px-3 text-xs font-medium text-white sm:min-h-8"
                        : "inline-flex min-h-9 shrink-0 items-center rounded-lg px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-950 sm:min-h-8"
                    }
                  >
                    {option.nativeName}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className={
          fullBleedMain
            ? "w-full flex-1 pb-28 md:pb-20"
            : "mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-12 md:pt-6"
        }
      >
        {children}
      </main>

      <footer className="no-print hidden border-t border-slate-200 bg-white py-5 md:block">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>{strings.footerNote}</p>
          <div className="flex items-center gap-4">
            <Link href="/volunteer" className="text-slate-700 hover:text-[#0b5d56] hover:underline">
              {strings.navVolunteer}
            </Link>
            <Link href="/sources" className="text-slate-700 hover:text-[#0b5d56] hover:underline">
              {strings.navSources}
            </Link>
            <Link href={`/guide?lang=${lang}`} className="text-slate-700 hover:text-[#0b5d56] hover:underline">
              {strings.printChecklist}
            </Link>
            <Link href="/submit" className="text-slate-700 hover:text-[#0b5d56] hover:underline">
              {strings.navSubmit}
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-sm md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <ul className="grid grid-cols-4" role="list">
          <li>
            <Link
              href="/"
              aria-current={pathname === "/" ? "page" : undefined}
              className={
                pathname === "/"
                  ? "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-[#0b5d56] text-xs font-medium text-[#0b5d56]"
                  : "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-xs font-medium text-slate-600"
              }
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3v-10.5Z" />
              </svg>
              <span>{strings.navHub}</span>
            </Link>
          </li>

          <li>
            {pathname === "/" && onMobileSearchTap ? (
              <button
                type="button"
                onClick={onMobileSearchTap}
                className="flex min-h-14 w-full flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-xs font-medium text-slate-600 active:text-[#0b5d56]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <span>{strings.navSearch}</span>
              </button>
            ) : (
              <Link
                href="/#universal-search"
                className="flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-xs font-medium text-slate-600"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <span>{strings.navSearch}</span>
              </Link>
            )}
          </li>

          <li>
            <Link
              href="/submit"
              aria-current={pathname === "/submit" ? "page" : undefined}
              className={
                pathname === "/submit"
                  ? "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-[#0b5d56] text-xs font-medium text-[#0b5d56]"
                  : "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-xs font-medium text-slate-600"
              }
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span>{strings.navSubmit}</span>
            </Link>
          </li>

          <li>
            <Link
              href="/volunteer"
              aria-current={pathname === "/volunteer" ? "page" : undefined}
              className={
                pathname === "/volunteer"
                  ? "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-[#0b5d56] text-xs font-medium text-[#0b5d56]"
                  : "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-xs font-medium text-slate-600"
              }
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M19 8v6M16 11h6" />
              </svg>
              <span>{strings.navVolunteer}</span>
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  );
}
