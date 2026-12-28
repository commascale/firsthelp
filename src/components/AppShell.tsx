"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_CONFIG, LANGUAGES, type LangCode } from "@/lib/config";
import { UI_STRINGS } from "@/lib/i18n";

interface AppShellProps {
  lang?: LangCode;
  onLangChange?: (next: LangCode) => void;
  onMobileSearchTap?: () => void;
  topBanner?: React.ReactNode;
  fullBleedMain?: boolean;
  children: React.ReactNode;
}

const PINNED_DESKTOP_LANGS: readonly LangCode[] = ["en", "es", "ar", "th"];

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
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!langMenuOpen) return;
    function handleOutside(e: PointerEvent) {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setLangMenuOpen(false);
    }
    window.addEventListener("pointerdown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("pointerdown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [langMenuOpen]);

  const pinnedDesktopOptions = LANGUAGES.filter((l) =>
    PINNED_DESKTOP_LANGS.includes(l.code)
  );
  const moreDesktopOptions = LANGUAGES.filter(
    (l) => !PINNED_DESKTOP_LANGS.includes(l.code)
  );
  const activeInMore = moreDesktopOptions.find((l) => l.code === lang);

  const navItems = [
    { href: "/", label: strings.navHub },
    { href: "/volunteer", label: strings.navVolunteer },
    { href: "/sources", label: strings.navSources },
    { href: "/submit", label: strings.navSubmit },
    { href: "/verify", label: strings.navVerify },
  ];

  return (
    <div dir={dir} className="flex min-h-screen flex-col overflow-x-clip bg-[#f4f6f5] text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:rounded-lg focus:bg-[#0b5d56] focus:px-4 focus:py-2 text-sm font-medium text-white"
      >
        {strings.skipToContent}
      </a>

      {topBanner}

      <header className="no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/92 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex h-15 items-center justify-between gap-3">
            <Link
              href="/"
              className="group flex min-h-11 items-center gap-2.5 text-start"
            >
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#063b36] to-[#0e7a6d] text-white shadow-sm ring-1 ring-teal-900/10 transition group-hover:scale-[1.03]"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 21s-7-4.4-8.5-9.2A5.2 5.2 0 0 1 12 6.6a5.2 5.2 0 0 1 8.5 5.2C19 16.6 12 21 12 21Z" />
                  <path d="M12 9.5v5M9.5 12h5" />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block font-[var(--font-display)] text-base font-extrabold tracking-tight text-slate-950">
                  {APP_CONFIG.name}
                </span>
                <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                  {APP_CONFIG.regionLabel}
                </span>
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
              {navItems.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={
                      active
                        ? "inline-flex h-9 items-center rounded-full bg-teal-50 px-3.5 text-sm font-semibold text-[#0b5d56]"
                        : "inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
                    }
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Compact inline 10-language switcher on desktop (4 instant pills + clean dropdown for 6 more) */}
            {onLangChange && (
              <div
                ref={langMenuRef}
                role="group"
                aria-label="Language selector"
                className="relative hidden items-center gap-0.5 rounded-full border border-slate-200/90 bg-slate-100/80 p-0.5 md:flex"
              >
                {pinnedDesktopOptions.map((option) => {
                  const active = option.code === lang;
                  return (
                    <button
                      key={option.code}
                      type="button"
                      lang={option.code}
                      aria-pressed={active}
                      onClick={() => {
                        onLangChange(option.code);
                        setLangMenuOpen(false);
                      }}
                      className={
                        active
                          ? "inline-flex h-8 shrink-0 items-center rounded-full bg-[#063b36] px-2.5 text-xs font-semibold text-white shadow-xs transition"
                          : "inline-flex h-8 shrink-0 items-center rounded-full px-2.5 text-xs font-medium text-slate-600 transition hover:bg-white/80 hover:text-slate-950"
                      }
                    >
                      {option.nativeName}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-expanded={langMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setLangMenuOpen((prev) => !prev)}
                  className={
                    activeInMore
                      ? "inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#063b36] px-2.5 text-xs font-semibold text-white shadow-xs transition"
                      : "inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-white/80 hover:text-slate-950"
                  }
                >
                  <span>{activeInMore ? activeInMore.nativeName : `+${moreDesktopOptions.length}`}</span>
                  <span aria-hidden="true" className="text-[10px] opacity-80">▾</span>
                </button>

                {langMenuOpen && (
                  <div
                    role="menu"
                    aria-label="More languages"
                    className="absolute end-0 top-full z-50 mt-2 w-52 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl ring-1 ring-slate-950/5"
                  >
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      All 10 Languages
                    </p>
                    {LANGUAGES.map((option) => {
                      const active = option.code === lang;
                      return (
                        <button
                          key={option.code}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          lang={option.code}
                          onClick={() => {
                            onLangChange(option.code);
                            setLangMenuOpen(false);
                          }}
                          className={
                            active
                              ? "flex w-full items-center justify-between rounded-xl bg-teal-50 px-2.5 py-2 text-start text-xs font-semibold text-[#0b5d56]"
                              : "flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-start text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-950"
                          }
                        >
                          <span>{option.nativeName}</span>
                          <span className="text-[11px] text-slate-400">
                            {option.englishName}
                            {option.dir === "rtl" ? " · RTL" : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Tablet nav row (md only when lg nav hidden) */}
          <nav
            aria-label="Primary tablet"
            className="hidden items-center gap-1 border-t border-slate-100 py-1.5 md:flex lg:hidden"
          >
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "inline-flex h-8 items-center rounded-full bg-teal-50 px-3 text-xs font-semibold text-[#0b5d56]"
                      : "inline-flex h-8 items-center rounded-full px-3 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  }
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Mobile 1-tap language strip */}
          {onLangChange && (
            <div
              role="group"
              aria-label="Mobile language selector"
              className="no-scrollbar flex items-center gap-1 overflow-x-auto border-t border-slate-100 py-1.5 md:hidden"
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
                        ? "inline-flex min-h-8 shrink-0 items-center rounded-full bg-[#063b36] px-3 text-xs font-semibold text-white"
                        : "inline-flex min-h-8 shrink-0 items-center rounded-full bg-slate-100/80 px-3 text-xs font-medium text-slate-700"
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
            ? "w-full flex-1 pb-28 md:pb-24"
            : "mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-12 md:pt-6"
        }
      >
        {children}
      </main>

      <footer className="no-print hidden border-t border-slate-200/80 bg-white py-6 md:block">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>{strings.footerNote}</p>
          <div className="flex items-center gap-4">
            <Link href="/volunteer" className="font-medium text-slate-700 hover:text-[#0b5d56] hover:underline">
              {strings.navVolunteer}
            </Link>
            <Link href="/sources" className="font-medium text-slate-700 hover:text-[#0b5d56] hover:underline">
              {strings.navSources}
            </Link>
            <Link href={`/guide?lang=${lang}`} className="font-medium text-slate-700 hover:text-[#0b5d56] hover:underline">
              {strings.printChecklist}
            </Link>
            <Link href="/submit" className="font-medium text-slate-700 hover:text-[#0b5d56] hover:underline">
              {strings.navSubmit}
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <ul className="grid grid-cols-4" role="list">
          <li>
            <Link
              href="/"
              aria-current={pathname === "/" ? "page" : undefined}
              className={
                pathname === "/"
                  ? "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-[#0b5d56] text-xs font-semibold text-[#0b5d56]"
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
                  ? "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-[#0b5d56] text-xs font-semibold text-[#0b5d56]"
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
                  ? "flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-2 border-[#0b5d56] text-xs font-semibold text-[#0b5d56]"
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
