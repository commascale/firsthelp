import type { CategoryCode } from "@/lib/config";

export interface CategoryTheme {
  dot: string;
  badgeBg: string;
  badgeText: string;
  medallionBg: string;
  medallionText: string;
  topBorder: string;
  activeBorder: string;
  activeBg: string;
}

export const CATEGORY_THEME: Record<CategoryCode, CategoryTheme> = {
  newcomer: {
    dot: "bg-[#0b5d56]",
    badgeBg: "bg-teal-50",
    badgeText: "text-[#0b5d56]",
    medallionBg: "bg-teal-100/80",
    medallionText: "text-[#0b5d56]",
    topBorder: "border-t-[#0b5d56]",
    activeBorder: "border-[#0b5d56]",
    activeBg: "bg-teal-50/80",
  },
  food: {
    dot: "bg-emerald-600",
    badgeBg: "bg-emerald-50",
    badgeText: "text-emerald-800",
    medallionBg: "bg-emerald-100/80",
    medallionText: "text-emerald-800",
    topBorder: "border-t-emerald-600",
    activeBorder: "border-emerald-600",
    activeBg: "bg-emerald-50/80",
  },
  addiction: {
    dot: "bg-rose-600",
    badgeBg: "bg-rose-50",
    badgeText: "text-rose-800",
    medallionBg: "bg-rose-100/80",
    medallionText: "text-rose-800",
    topBorder: "border-t-rose-600",
    activeBorder: "border-rose-600",
    activeBg: "bg-rose-50/80",
  },
  housing: {
    dot: "bg-amber-600",
    badgeBg: "bg-amber-50",
    badgeText: "text-amber-900",
    medallionBg: "bg-amber-100/80",
    medallionText: "text-amber-900",
    topBorder: "border-t-amber-600",
    activeBorder: "border-amber-600",
    activeBg: "bg-amber-50/80",
  },
  health: {
    dot: "bg-sky-600",
    badgeBg: "bg-sky-50",
    badgeText: "text-sky-800",
    medallionBg: "bg-sky-100/80",
    medallionText: "text-sky-800",
    topBorder: "border-t-sky-600",
    activeBorder: "border-sky-600",
    activeBg: "bg-sky-50/80",
  },
  legal: {
    dot: "bg-indigo-600",
    badgeBg: "bg-indigo-50",
    badgeText: "text-indigo-800",
    medallionBg: "bg-indigo-100/80",
    medallionText: "text-indigo-800",
    topBorder: "border-t-indigo-600",
    activeBorder: "border-indigo-600",
    activeBg: "bg-indigo-50/80",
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
