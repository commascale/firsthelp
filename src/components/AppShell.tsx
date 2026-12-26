"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_CONFIG, LANGUAGES, type LangCode } from "@/lib/config";
import { UI_STRINGS } from "@/lib/i18n";
import { clearCachedBundle } from "@/lib/hubData";

interface AppShellProps {
  lang?: LangCode;
  onLangChange?: (next: LangCode) => void;
  onMobileSearchTap?: () => void;
  topBanner?: React.ReactNode;
  children: React.ReactNode;
}

export function AppShell({
  lang = "en",
  onLangChange,
  onMobileSearchTap,
  topBanner,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const strings = UI_STRINGS[lang];
  const dir = LANGUAGES.find((l) => l.code === lang)?.dir ?? "ltr";

  function handleQuickExit() {
    clearCachedBundle();
    try {
      window.sessionStorage.clear();
    } catch {
      // Ignore storage errors
    }
    window.location.replace("https://www.weather.gov/");
  }

  return (
    <div dir={dir} className="flex min-h-screen flex-col bg-[#f8f7f3] text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:rounded-lg focus:bg-[#0b5d56] focus:px-4 focus:py-2 text-sm font-semibold text-white"
      >
        {strings.skipToContent}
      </a>

      {topBanner}

      <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 py-2.5 sm:px-6">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              className="flex min-h-11 items-center gap-2.5 text-start"
            >
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0b5d56] text-sm font-black text-white shadow-xs"
              >
                FH
              </span>
              <span className="min-w-0">
                <span className="block text-base font-extrabold tracking-tight text-slate-950 sm:text-lg">
                  {APP_CONFIG.name}
                </span>
                <span className="hidden text-xs font-medium text-slate-600 sm:block">
                  {APP_CONFIG.regionLabel}
                </span>
              </span>
            </Link>

            <div className="flex items-center gap-1.5">
              {/* Desktop Primary Nav */}
              <nav aria-label="Primary" className="hidden items-center gap-1.5 md:flex">
                <Link
                  href="/"
                  aria-current={pathname === "/" ? "page" : undefined}
                  className={
                    pathname === "/"
                      ? "inline-flex min-h-11 items-center rounded-xl bg-teal-50 px-3.5 py-2 text-xs font-bold text-[#0b5d56] ring-1 ring-[#0b5d56]/25"
                      : "inline-flex min-h-11 items-center rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  }
                >
                  {strings.navHub}
                </Link>
                <Link
                  href="/sources"
                  aria-current={pathname === "/sources" ? "page" : undefined}
                  className={
                    pathname === "/sources"
                      ? "inline-flex min-h-11 items-center rounded-xl bg-teal-50 px-3.5 py-2 text-xs font-bold text-[#0b5d56] ring-1 ring-[#0b5d56]/25"
                      : "inline-flex min-h-11 items-center rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  }
                >
                  {strings.navSources}
                </Link>
                <Link
                  href="/submit"
                  aria-current={pathname === "/submit" ? "page" : undefined}
                  className={
                    pathname === "/submit"
                      ? "inline-flex min-h-11 items-center rounded-xl bg-teal-50 px-3.5 py-2 text-xs font-bold text-[#0b5d56] ring-1 ring-[#0b5d56]/25"
                      : "inline-flex min-h-11 items-center rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  }
                >
                  {strings.navSubmit}
                </Link>
                <Link
                  href="/verify"
                  aria-current={pathname === "/verify" ? "page" : undefined}
                  className={
                    pathname === "/verify"
                      ? "inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white"
                      : "inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                  }
                >
                  {strings.navVerify}
                </Link>
              </nav>

              {/* Survivor-Safe Quick Exit Button */}
              <button
                type="button"
                onClick={handleQuickExit}
                className="inline-flex min-h-11 items-center rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900 transition hover:bg-rose-100"
              >
                {strings.quickExit}
              </button>
            </div>
          </div>

          {onLangChange && (
            <div
              role="group"
              aria-label="Language selector"
              className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5"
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
                        ? "min-h-10 shrink-0 rounded-full bg-[#0b5d56] px-3.5 py-1.5 text-xs font-bold text-white shadow-xs"
                        : "min-h-10 shrink-0 rounded-full border border-slate-300/90 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-100"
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
        className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-12 md:pt-8"
      >
        {children}
      </main>

      <footer className="no-print hidden border-t border-slate-200 bg-white py-6 md:block">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>{strings.footerNote}</p>
          <p>
            <Link href="/sources" className="font-semibold underline hover:text-[#0b5d56]">
              {strings.navSources}
            </Link>{" "}
            · {APP_CONFIG.name} · MIT Open Source · AWS Amplify Gen 3
          </p>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <ul className="grid grid-cols-4" role="list">
          <li>
            <Link
              href="/"
              aria-current={pathname === "/" ? "page" : undefined}
              className={
                pathname === "/"
                  ? "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-[#0b5d56] text-xs font-bold text-[#0b5d56]"
                  : "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-xs font-medium text-slate-600"
              }
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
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
                  strokeWidth="2"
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
                  strokeWidth="2"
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
                  ? "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-[#0b5d56] text-xs font-bold text-[#0b5d56]"
                  : "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-xs font-medium text-slate-600"
              }
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span>{strings.navSubmit}</span>
            </Link>
          </li>

          <li>
            <Link
              href="/verify"
              aria-current={pathname === "/verify" ? "page" : undefined}
              className={
                pathname === "/verify"
                  ? "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-[#0b5d56] text-xs font-bold text-[#0b5d56]"
                  : "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-transparent text-xs font-medium text-slate-600"
              }
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="m9 12 2 2 4-4" />
                <path d="M12 3 4 7v6c0 5 3.5 7.5 8 9 4.5-1.5 8-4 8-9V7l-8-4Z" />
              </svg>
              <span>{strings.navVerify}</span>
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  );
}
