import { Suspense } from "react";
import { getCachedHubBundle } from "@/lib/hubServer";
import { SourcesPageClient } from "@/components/SourcesPageClient";

async function SourcesLoader() {
  const bundle = await getCachedHubBundle();
  return <SourcesPageClient bundle={bundle} />;
}

export default function SourcesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-12 text-center text-sm text-slate-600">
          Loading data sources and social pipeline...
        </div>
      }
    >
      <SourcesLoader />
    </Suspense>
  );
}
