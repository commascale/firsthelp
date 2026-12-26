import { NextResponse } from "next/server";
import type { CategoryCode } from "@/lib/config";

interface ProPublicaOrg {
  ein?: number | string;
  name?: string;
  city?: string;
  state?: string;
  ntee_code?: string | null;
  subsection_code?: number;
}

export interface IrsLookupMatch {
  ein: string;
  name: string;
  city: string;
  state: string;
  nteeCode: string | null;
  suggestedCategory: CategoryCode;
  isFaithBased: boolean;
  propublicaUrl: string;
}

function formatEin(raw: number | string | undefined): string {
  const digits = String(raw ?? "").replace(/\D/g, "").padStart(9, "0");
  if (digits.length !== 9) return "";
  return `${digits.slice(0, 2)}-${digits.slice(2)}`;
}

function mapNteeToCategory(ntee: string | null | undefined, name: string): {
  category: CategoryCode;
  isFaithBased: boolean;
} {
  const code = (ntee ?? "").toUpperCase();
  const lower = name.toLowerCase();
  const isFaithBased =
    code.startsWith("X") ||
    /\b(catholic|islamic|muslim|jewish|lutheran|baptist|methodist|church|mosque|masjid|synagogue|gurdwara|sikh|st\.?\s*vincent|salvation\s*army|capuchin|bowery\s*mission|camillus|zaman|icna|samaritas|ibn\s*sina)\b/i.test(
      lower
    );

  if (code.startsWith("K3") || /\bfood|pantry|harvest|gleaner|soup\s*kitchen|feeding\b/i.test(lower)) {
    return { category: "food", isFaithBased };
  }
  if (code.startsWith("L4") || /\bshelter|homeless|housing|mission\b/i.test(lower)) {
    return { category: "housing", isFaithBased };
  }
  if (code.startsWith("F2") || /\baddiction|recovery|detox|narcotic|substance\b/i.test(lower)) {
    return { category: "addiction", isFaithBased };
  }
  if (code.startsWith("E") || /\bclinic|health|medical|dental\b/i.test(lower)) {
    return { category: "health", isFaithBased };
  }
  if (code.startsWith("I8") || /\blegal\s*aid|law\s*center|justice\b/i.test(lower)) {
    return { category: "legal", isFaithBased };
  }
  if (code.startsWith("P84") || /\brefugee|immigrant|newcomer|new\s*american\b/i.test(lower)) {
    return { category: "newcomer", isFaithBased };
  }
  return { category: "food", isFaithBased };
}

/**
 * Live 50-state IRS 501(c)(3) Nonprofit Explorer proxy (ProPublica EO BMF API).
 * Zero API key; strictly read-only lookup for verifying EINs & discovering local nonprofits nationwide.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 120);
  const state = (url.searchParams.get("state") ?? "").trim().toUpperCase();

  if (q.length < 2) {
    return NextResponse.json(
      { error: "Enter at least 2 characters to search the IRS 501(c)(3) registry." },
      { status: 400 }
    );
  }

  const params = new URLSearchParams();
  params.set("q", q);
  if (/^[A-Z]{2}$/.test(state)) {
    params.set("state[id]", state);
  }
  // c_code[id]=3 filters specifically to 501(c)(3) tax-exempt charitable nonprofits
  params.set("c_code[id]", "3");

  const apiUrl = `https://projects.propublica.org/nonprofits/api/v2/search.json?${params.toString()}`;

  try {
    const res = await fetch(apiUrl, {
      headers: {
        accept: "application/json",
        "user-agent": "FirstHelpCivicHub/1.0",
      },
      signal: AbortSignal.timeout(7000),
      next: { revalidate: 3600 },
    });

    // ProPublica returns HTTP 404 when a query has 0 matches
    if (res.status === 404) {
      return NextResponse.json({ results: [], source: "IRS EO BMF via ProPublica" });
    }
    if (!res.ok) {
      return NextResponse.json(
        { error: `IRS lookup unavailable (HTTP ${res.status}).` },
        { status: 502 }
      );
    }

    const data = (await res.json()) as { organizations?: ProPublicaOrg[] };
    const results: IrsLookupMatch[] = (data.organizations ?? [])
      .slice(0, 8)
      .map((org) => {
        const ein = formatEin(org.ein);
        const name = String(org.name ?? "").trim();
        const mapped = mapNteeToCategory(org.ntee_code, name);
        return {
          ein,
          name,
          city: String(org.city ?? "").trim(),
          state: String(org.state ?? "").trim().toUpperCase(),
          nteeCode: org.ntee_code ? String(org.ntee_code) : null,
          suggestedCategory: mapped.category,
          isFaithBased: mapped.isFaithBased,
          propublicaUrl: ein
            ? `https://projects.propublica.org/nonprofits/organizations/${ein.replace("-", "")}`
            : "https://projects.propublica.org/nonprofits/",
        };
      })
      .filter((r) => Boolean(r.ein && r.name));

    return NextResponse.json({
      results,
      source: "IRS 501(c)(3) Exempt Organizations BMF",
    });
  } catch {
    return NextResponse.json(
      { error: "IRS lookup timed out. You can still submit the organization manually." },
      { status: 504 }
    );
  }
}
