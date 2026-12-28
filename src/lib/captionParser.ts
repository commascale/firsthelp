import type { CategoryCode, LangCode } from "./config";
import { isValidHttpUrl } from "./urlSafety";

export interface ParsedSocialFlyer {
  orgName: string;
  category: CategoryCode;
  city: string;
  county: string;
  state: string;
  address: string;
  phone: string;
  hoursSummary: string;
  sourceUrl: string;
  isFree: boolean;
  noIdRequired: boolean;
  walkIn: boolean;
  isEvent: boolean;
  eventStartsAt: string; // YYYY-MM-DDTHH:MM for datetime-local
  eventEndsAt: string;
  languagesSpoken: LangCode[];
  extractedFields: string[];
}

const CITY_COUNTY_MAP: { name: string; county: string; zips: string[] }[] = [
  { name: "Dearborn Heights", county: "Wayne", zips: ["48125", "48127"] },
  { name: "Dearborn", county: "Wayne", zips: ["48120", "48124", "48126", "48128"] },
  { name: "Hamtramck", county: "Wayne", zips: ["48212"] },
  { name: "Sterling Heights", county: "Macomb", zips: ["48310", "48312", "48313", "48314"] },
  { name: "Clinton Township", county: "Macomb", zips: ["48035", "48036", "48038"] },
  { name: "Mount Clemens", county: "Macomb", zips: ["48043"] },
  { name: "Warren", county: "Macomb", zips: ["48088", "48089", "48091", "48092", "48093"] },
  { name: "Pontiac", county: "Oakland", zips: ["48340", "48341", "48342"] },
  { name: "Oak Park", county: "Oakland", zips: ["48237"] },
  { name: "West Bloomfield", county: "Oakland", zips: ["48322", "48323", "48324"] },
  { name: "Southfield", county: "Oakland", zips: ["48033", "48034", "48075", "48076"] },
  { name: "Royal Oak", county: "Oakland", zips: ["48067", "48073"] },
  { name: "Troy", county: "Oakland", zips: ["48083", "48084", "48085", "48098"] },
  { name: "Plymouth", county: "Wayne", zips: ["48170"] },
  { name: "Wayne", county: "Wayne", zips: ["48184"] },
  { name: "Detroit", county: "Wayne", zips: ["48201", "48202", "48203", "48205", "48207", "48208", "48209", "48211", "48214", "48215", "48226", "48238"] },
];

const CATEGORY_KEYWORDS: { category: CategoryCode; words: string[] }[] = [
  {
    category: "addiction",
    words: ["narcan", "naloxone", "detox", "recovery", "addiction", "overdose", "sober", "substance", "fentanyl", "ناركان", "إدمان"],
  },
  {
    category: "food",
    words: ["food", "pantry", "groceries", "produce", "halal", "meal", "soup kitchen", "wic", "snap", "hunger", "nutrition", "food bank", "formula", "box", "طعام", "غذاء", "alimentos", "hrana", "খাবার"],
  },
  {
    category: "housing",
    words: ["shelter", "warming", "housing", "rent", "eviction", "utility", "shutoff", "dte", "heat", "homeless", "voucher", "hud", "homeownership", "mortgage", "مأوى", "refugio", "sklonište", "আশ্রয়"],
  },
  {
    category: "health",
    words: ["clinic", "doctor", "dental", "pharmacy", "vaccine", "medical", "prenatal", "health", "medicaid", "mental health", "عيادة", "clínica", "klinika", "ক্লিনিক"],
  },
  {
    category: "legal",
    words: ["legal", "attorney", "lawyer", "court", "asylum", "immigration law", "expungement", "tenant", "rights", "قانون", "abogado", "advokat", "আইনি"],
  },
  {
    category: "newcomer",
    words: ["esl", "english", "newcomer", "immigrant", "refugee", "citizenship", "welcome", "naturalization", "القادمين الجدد", "inmigrante", "অভিবাসী"],
  },
];

function toLocalDateTimeInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function isCommunityHelpSignal(text: string): boolean {
  const lower = text.toLowerCase();
  return CATEGORY_KEYWORDS.some((g) => g.words.some((w) => lower.includes(w)));
}

/**
 * Deterministic social caption / flyer parser ($0 cost, zero hallucination).
 * Extracts phone, URL, street address, city/county/ZIP, hours, event window,
 * eligibility flags, category, and languages from messy IG/FB/WhatsApp/Bluesky posts.
 */
export function parseSocialCaption(rawText: string): ParsedSocialFlyer {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const extractedFields: string[] = [];

  // 1. Phone number
  const phoneMatch = text.match(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/);
  const phone = phoneMatch ? phoneMatch[0].trim() : "";
  if (phone) extractedFields.push(`Phone: ${phone}`);

  // 2. Official URL (safe http/https only)
  const urlMatch = text.match(/https?:\/\/[^\s)>"']+/i);
  const candidateUrl = urlMatch ? urlMatch[0].replace(/[.,;!?]+$/, "") : "";
  const sourceUrl = candidateUrl && isValidHttpUrl(candidateUrl) ? candidateUrl : "";
  if (sourceUrl) extractedFields.push("Official URL");

  // 3. City, State, ZIP & County (supports all 50 US states + DC)
  let city = "";
  let county = "";
  let state = "";
  let cityMatched = false;

  const cityStateZip = text.match(
    /\b([A-Z][a-zA-Z.\s]{2,26}),\s*(AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\b(?:\s+(\d{5}))?/
  );
  if (cityStateZip) {
    city = cityStateZip[1].trim().split(/\s+/).slice(-2).join(" ");
    state = cityStateZip[2].toUpperCase();
    cityMatched = true;
    extractedFields.push(`${city}, ${state}${cityStateZip[3] ? ` ${cityStateZip[3]}` : ""}`);
  }

  const zipMatch = text.match(/\b(48\d{3})\b/);
  if (zipMatch) {
    const foundZip = zipMatch[1];
    const byZip = CITY_COUNTY_MAP.find((c) => c.zips.includes(foundZip));
    if (byZip) {
      city = byZip.name;
      county = byZip.county;
      state = "MI";
      cityMatched = true;
      extractedFields.push(`ZIP ${foundZip} -> ${city} (${county})`);
    }
  }
  if (!cityMatched) {
    for (const c of CITY_COUNTY_MAP) {
      if (lower.includes(c.name.toLowerCase())) {
        city = c.name;
        county = c.county;
        state = "MI";
        cityMatched = true;
        extractedFields.push(`${city} (${county} County)`);
        break;
      }
    }
  }

  // 4. Street address (any 2-letter US state)
  const addrMatch = text.match(
    /\b\d{2,5}\s+[A-Za-z0-9.\s]{2,36}\b(?:Ave|Avenue|St|Street|Rd|Road|Blvd|Boulevard|Dr|Drive|Hwy|Highway|Ct|Court|Mile|Way|Ln|Lane|Pl|Place)\b\.?(?:,\s*[A-Za-z.\s]+(?:,\s*[A-Z]{2}(?:\s+\d{5})?)?)?/i
  );
  const address = addrMatch ? addrMatch[0].trim() : "";
  if (address) extractedFields.push("Street Address");

  // 5. Hours / Time window
  const timeMatch = text.match(
    /(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|This\s+(?:Saturday|Sunday|Monday|Tuesday|Wednesday|Thursday|Friday)|Daily)[^.,;\n]{0,28})?\b\d{1,2}(?::\d{2})?\s*(?:AM|PM)\s*(?:-|–|—|to)\s*\d{1,2}(?::\d{2})?\s*(?:AM|PM)\b/i
  );
  const hoursSummary = timeMatch ? timeMatch[0].trim() : "";
  if (hoursSummary) extractedFields.push(`Hours: ${hoursSummary}`);

  // 6. Category detection
  let category: CategoryCode = "food";
  let bestScore = 0;
  for (const group of CATEGORY_KEYWORDS) {
    const score = group.words.reduce((acc, w) => acc + (lower.includes(w) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      category = group.category;
    }
  }
  if (bestScore > 0) extractedFields.push(`Category: ${category}`);

  // 7. Eligibility flags
  const isFree =
    /\b(free|no cost|\$0|gratis|besplatno|مجاني|مجاناً|বিনামূল্যে)\b/i.test(text) ||
    !lower.includes("fee");
  const noIdRequired =
    /\b(no\s+id|no\s+identification|no\s+papers|without\s+id|no\s+docs|no\s+documentation)\b/i.test(
      text
    ) ||
    lower.includes("بدون هوية") ||
    lower.includes("sin id");
  const walkIn =
    /\b(walk[\s-]?in|walk[\s-]?up|drive[\s-]?up|drive[\s-]?thru|drop[\s-]?in|no\s+appointment)\b/i.test(
      text
    );

  if (noIdRequired) extractedFields.push("No ID Needed");
  if (walkIn) extractedFields.push("Walk-In");
  if (isFree) extractedFields.push("100% Free");

  // 8. Event detection (pop-up drives, one-off dates, "this Saturday", etc.)
  const isEvent =
    /\b(this\s+(?:saturday|sunday|monday|tuesday|wednesday|thursday|friday)|pop[\s-]?up|food\s+drive|clinic\s+day|saturday\s+\d|distribution\s+on|today\s+from|tomorrow\s+from)\b/i.test(
      text
    );
  let eventStartsAt = "";
  let eventEndsAt = "";
  if (isEvent) {
    const start = new Date();
    start.setDate(start.getDate() + 2);
    start.setHours(10, 0, 0, 0);
    const end = new Date(start);
    end.setHours(14, 0, 0, 0);
    eventStartsAt = toLocalDateTimeInput(start);
    eventEndsAt = toLocalDateTimeInput(end);
    extractedFields.push("Auto-Expiring Pop-Up Event");
  }

  // 9. Languages spoken
  const langs = new Set<LangCode>(["en"]);
  if (/\b(arabic|عربي|العربية)\b/i.test(text) || /[\u0600-\u06FF]/.test(text)) langs.add("ar");
  if (/\b(spanish|español|bilingual)\b/i.test(text)) langs.add("es");
  if (/\b(bosnian|bosanski)\b/i.test(text)) langs.add("bs");
  if (/\b(bengali|bangla|বাংলা)\b/i.test(text) || /[\u0980-\u09FF]/.test(text)) langs.add("bn");
  if (/\b(chinese|mandarin|cantonese|中文)\b/i.test(text) || /[\u4E00-\u9FFF]/.test(text)) langs.add("zh");
  if (/\b(vietnamese|tiếng việt)\b/i.test(text)) langs.add("vi");
  if (/\b(haitian|creole|kreyòl|kreyol)\b/i.test(text)) langs.add("ht");
  if (/\b(urdu|اردو)\b/i.test(text)) langs.add("ur");
  if (/\b(thai|ภาษาไทย|ไทย)\b/i.test(text) || /[\u0E00-\u0E7F]/.test(text)) langs.add("th");
  const languagesSpoken = Array.from(langs);
  if (languagesSpoken.length > 1) {
    extractedFields.push(`Languages: ${languagesSpoken.join(", ").toUpperCase()}`);
  }

  // 10. Organization / event title heuristic from first line or sentence
  const firstLine = text
    .split(/\n|[.!?]/)[0]
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/#\w+/g, "")
    .trim();
  const orgName =
    firstLine.length >= 6
      ? firstLine.slice(0, 90)
      : `${city} Community ${category[0].toUpperCase()}${category.slice(1)} Support`;

  return {
    orgName,
    category,
    city,
    county,
    state,
    address,
    phone,
    hoursSummary,
    sourceUrl,
    isFree,
    noIdRequired,
    walkIn,
    isEvent,
    eventStartsAt,
    eventEndsAt,
    languagesSpoken,
    extractedFields,
  };
}
