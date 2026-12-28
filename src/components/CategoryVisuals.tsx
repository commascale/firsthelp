import type { CategoryCode } from "@/lib/config";

export interface CategoryTheme {
  dot: string;
  badgeBg: string;
  badgeText: string;
  solidBg: string;
  cardTint: string;
  cardBorder: string;
  cardRing: string;
  sideAccent: string;
  activeChipBg: string;
}

export const CATEGORY_THEME: Record<CategoryCode, CategoryTheme> = {
  newcomer: {
    dot: "bg-[#0b5d56]",
    badgeBg: "bg-teal-50",
    badgeText: "text-[#0b5d56]",
    solidBg: "bg-[#0b5d56]",
    cardTint: "bg-gradient-to-br from-teal-50/90 via-white to-emerald-50/40",
    cardBorder: "border-teal-200/80",
    cardRing: "ring-[#0b5d56]",
    sideAccent: "border-s-[#0b5d56]",
    activeChipBg: "bg-[#0b5d56]",
  },
  food: {
    dot: "bg-emerald-600",
    badgeBg: "bg-emerald-50",
    badgeText: "text-emerald-800",
    solidBg: "bg-emerald-600",
    cardTint: "bg-gradient-to-br from-emerald-50/90 via-white to-lime-50/40",
    cardBorder: "border-emerald-200/80",
    cardRing: "ring-emerald-600",
    sideAccent: "border-s-emerald-600",
    activeChipBg: "bg-emerald-700",
  },
  addiction: {
    dot: "bg-rose-600",
    badgeBg: "bg-rose-50",
    badgeText: "text-rose-800",
    solidBg: "bg-rose-600",
    cardTint: "bg-gradient-to-br from-rose-50/90 via-white to-orange-50/35",
    cardBorder: "border-rose-200/80",
    cardRing: "ring-rose-600",
    sideAccent: "border-s-rose-600",
    activeChipBg: "bg-rose-700",
  },
  housing: {
    dot: "bg-amber-600",
    badgeBg: "bg-amber-50",
    badgeText: "text-amber-900",
    solidBg: "bg-amber-600",
    cardTint: "bg-gradient-to-br from-amber-50/95 via-white to-yellow-50/40",
    cardBorder: "border-amber-200/90",
    cardRing: "ring-amber-600",
    sideAccent: "border-s-amber-500",
    activeChipBg: "bg-amber-700",
  },
  health: {
    dot: "bg-sky-600",
    badgeBg: "bg-sky-50",
    badgeText: "text-sky-800",
    solidBg: "bg-sky-600",
    cardTint: "bg-gradient-to-br from-sky-50/90 via-white to-cyan-50/40",
    cardBorder: "border-sky-200/80",
    cardRing: "ring-sky-600",
    sideAccent: "border-s-sky-600",
    activeChipBg: "bg-sky-700",
  },
  legal: {
    dot: "bg-indigo-600",
    badgeBg: "bg-indigo-50",
    badgeText: "text-indigo-800",
    solidBg: "bg-indigo-600",
    cardTint: "bg-gradient-to-br from-indigo-50/90 via-white to-violet-50/40",
    cardBorder: "border-indigo-200/80",
    cardRing: "ring-indigo-600",
    sideAccent: "border-s-indigo-600",
    activeChipBg: "bg-indigo-700",
  },
};

export function CategoryIcon({
  category,
  className = "h-4 w-4",
}: {
  category: CategoryCode;
  className?: string;
}) {
  switch (category) {
    case "food":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 11h16l-1.5 8.5a2 2 0 0 1-2 1.5H7.5a2 2 0 0 1-2-1.5L4 11Z" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      );
    case "housing":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V20h14V9.5" />
          <path d="M9.5 20v-6h5v6" />
        </svg>
      );
    case "health":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <path d="M12 8.5v7M8.5 12h7" />
        </svg>
      );
    case "legal":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3v17M5 7h14M7 7l-2.5 6h5L7 7Zm10 0-2.5 6h5L17 7ZM8 20h8" />
        </svg>
      );
    case "addiction":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20.5s-7-4.5-8.5-9A5 5 0 0 1 12 6.8a5 5 0 0 1 8.5 4.7c-1.5 4.5-8.5 9-8.5 9Z" />
          <path d="M9.5 12h5M12 9.5v5" />
        </svg>
      );
    case "newcomer":
    default:
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18" />
        </svg>
      );
  }
}
