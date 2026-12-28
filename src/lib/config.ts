export const US_STATE_CODES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA",
  "ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR",
  "PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY",
] as const;

export const APP_CONFIG = {
  /** Locked brand identity */
  name: "FirstHelp",
  slug: "firsthelp",
  regionLabel: "National Community Help Directory",
  counties: ["Wayne", "Oakland", "Macomb"] as const,
} as const;

export type LangCode =
  | "en"
  | "ar"
  | "es"
  | "bs"
  | "bn"
  | "zh"
  | "vi"
  | "ht"
  | "ur"
  | "th";

export interface LangOption {
  code: LangCode;
  nativeName: string;
  englishName: string;
  dir: "ltr" | "rtl";
}

export const LANGUAGES: readonly LangOption[] = [
  { code: "en", nativeName: "English", englishName: "English", dir: "ltr" },
  { code: "es", nativeName: "Español", englishName: "Spanish", dir: "ltr" },
  { code: "ar", nativeName: "العربية", englishName: "Arabic", dir: "rtl" },
  { code: "zh", nativeName: "中文", englishName: "Chinese", dir: "ltr" },
  { code: "vi", nativeName: "Tiếng Việt", englishName: "Vietnamese", dir: "ltr" },
  { code: "th", nativeName: "ไทย", englishName: "Thai", dir: "ltr" },
  { code: "ht", nativeName: "Kreyòl", englishName: "Haitian Creole", dir: "ltr" },
  { code: "ur", nativeName: "اردو", englishName: "Urdu", dir: "rtl" },
  { code: "bn", nativeName: "বাংলা", englishName: "Bengali", dir: "ltr" },
  { code: "bs", nativeName: "Bosanski", englishName: "Bosnian", dir: "ltr" },
] as const;

export const VALID_LANG_CODES: readonly LangCode[] = LANGUAGES.map((l) => l.code);

export type CategoryCode =
  | "newcomer"
  | "food"
  | "addiction"
  | "housing"
  | "legal"
  | "health";

/**
 * Deterministic crisis trigger words (zero LLM).
 * Any match immediately elevates the emergency 911 / 988 / SAMHSA / DV banner.
 */
export const CRISIS_KEYWORDS = [
  "overdose",
  "narcan",
  "suicide",
  "kill myself",
  "self harm",
  "unsafe",
  "domestic",
  "abuse",
  "shelter tonight",
  "homeless tonight",
  "detox",
  "withdraw",
  "988",
  "911",
  "جرعة زائدة",
  "انتحار",
  "مأوى",
  "sobredosis",
  "suicidio",
  "refugio",
  "predoziranje",
  "sklonište",
  "ওভারডোজ",
  "আশ্রয়",
  "过量",
  "自杀",
  "庇护所",
  "quá liều",
  "tự tử",
  "nơi trú ẩn",
  "abri",
  "ijans",
  "خودکشی",
  "پناہ گاہ",
  "ฆ่าตัวตาย",
  "ที่พักพิง",
  "ฉุกเฉิน",
] as const;

export function hasCrisisKeyword(query: string): boolean {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return false;
  return CRISIS_KEYWORDS.some((kw) => normalized.includes(kw));
}

export const EMERGENCY_CONTACTS = [
  {
    id: "911",
    label: "911",
    tel: "911",
    desc: "Immediate danger or overdose emergency",
  },
  {
    id: "988",
    label: "988 Suicide & Crisis Lifeline",
    tel: "988",
    desc: "Call or text 24/7 — free & confidential",
  },
  {
    id: "samhsa",
    label: "SAMHSA Helpline: 1-800-662-4357",
    tel: "18006624357",
    desc: "24/7 addiction & mental health referrals",
  },
  {
    id: "dv",
    label: "Domestic Violence: 1-800-799-7233",
    tel: "18007997233",
    desc: "24/7 confidential safety support",
  },
] as const;
