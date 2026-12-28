import { Suspense } from "react";
import { VALID_LANG_CODES, type LangCode } from "@/lib/config";
import { getCachedHubBundle } from "@/lib/hubServer";
import { PrintableGuideClient } from "@/components/PrintableGuideClient";

const VALID_LANGS: readonly LangCode[] = VALID_LANG_CODES;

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

  let bundle = await getCachedHubBundle(initialLang);
  if (
    bundle &&
    (savedIds.length > 0 || initialCounties.length > 0 || initialCities.length > 0)
  ) {
    try {
      const { createClientFromEnv } = await import("@aws-amplifygen3/backend-client-js");
      const backend = createClientFromEnv();
      const { data } = await backend.rpc("query_directory_resources", {
        p_lang: initialLang,
        p_ids: savedIds.length > 0 ? savedIds : null,
        p_counties: initialCounties.length > 0 ? initialCounties : null,
        p_cities: initialCities.length > 0 ? initialCities : null,
        p_category: params?.cat || null,
        p_limit: 80,
        p_offset: 0,
      });
      if (data && Array.isArray(data.resources) && data.resources.length > 0) {
        bundle = {
          ...bundle,
          resources: data.resources,
          translations: data.translations ?? bundle.translations,
        };
      }
    } catch {
      // Fallback to bootstrap bundle gracefully
    }
  }

  return (
    <PrintableGuideClient
      initialBundle={bundle}
      initialLang={initialLang}
      initialSavedIds={savedIds}
      initialCounties={initialCounties}
      initialCities={initialCities}
      initialCategory={params?.cat ?? ""}
      initialMode={
        params?.mode === "poster"
          ? "poster"
          : params?.mode === "tearoff"
            ? "tearoff"
            : savedIds.length > 0
              ? "plan"
              : "directory"
      }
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
