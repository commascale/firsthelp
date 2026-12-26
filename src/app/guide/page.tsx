import { Suspense } from "react";
import type { LangCode } from "@/lib/config";
import { getCachedHubBundle } from "@/lib/hubServer";
import { PrintableGuideClient } from "@/components/PrintableGuideClient";

const VALID_LANGS: readonly LangCode[] = ["en", "ar", "es", "bs", "bn"];

async function GuideLoader({
  searchParams,
}: {
  searchParams: Promise<{
    lang?: string;
    ids?: string;
    counties?: string;
    cities?: string;
    cat?: string;
    mode?: string;
  }>;
}) {
  const params = await searchParams;
  const rawLang = params?.lang as LangCode | undefined;
  const initialLang: LangCode =
    rawLang && VALID_LANGS.includes(rawLang) ? rawLang : "en";
  const bundle = await getCachedHubBundle(initialLang);
  const savedIds = (params?.ids ?? "")
    .split(",")
    .map((n) => Number(n.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  const initialCounties = (params?.counties ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const initialCities = (params?.cities ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <PrintableGuideClient
      initialBundle={bundle}
      initialLang={initialLang}
      initialSavedIds={savedIds}
      initialCounties={initialCounties}
      initialCities={initialCities}
      initialCategory={params?.cat ?? ""}
      initialMode={params?.mode === "poster" ? "poster" : savedIds.length > 0 ? "plan" : "directory"}
    />
  );
}

export default function PrintableGuidePage({
  searchParams,
}: {
  searchParams: Promise<{
    lang?: string;
    ids?: string;
    counties?: string;
    cities?: string;
    cat?: string;
    mode?: string;
  }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-12 text-center text-sm text-slate-600">
          Loading printable community guide...
        </div>
      }
    >
      <GuideLoader searchParams={searchParams} />
    </Suspense>
  );
}
