import { Suspense } from "react";
import type { LangCode } from "@/lib/config";
import { getCachedHubBundle } from "@/lib/hubServer";
import { PrintableGuideClient } from "@/components/PrintableGuideClient";

const VALID_LANGS: readonly LangCode[] = ["en", "ar", "es", "bs", "bn"];

async function GuideLoader({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const [bundle, params] = await Promise.all([getCachedHubBundle(), searchParams]);
  const rawLang = params?.lang as LangCode | undefined;
  const initialLang: LangCode =
    rawLang && VALID_LANGS.includes(rawLang) ? rawLang : "en";
  return <PrintableGuideClient initialBundle={bundle} initialLang={initialLang} />;
}

export default function PrintableGuidePage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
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
