import { Suspense } from "react";
import { CommunityHubClient } from "@/components/CommunityHubClient";
import { getCachedHubBundle } from "@/lib/hubServer";

function HubShellSkeleton() {
  return (
    <div className="min-h-screen bg-[#f8f7f3]">
      <div className="h-10 border-b border-amber-200/80 bg-amber-50/70" />
      <div className="h-24 border-b border-slate-200 bg-white" />
      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        <div className="h-7 w-72 rounded bg-slate-200" />
        <div className="mt-2 h-4 w-96 max-w-full rounded bg-slate-200/70" />
        <div className="mt-4 h-12 w-full rounded-xl border border-slate-200 bg-white" />
        <div className="mt-8 grid gap-3.5 md:grid-cols-2">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="h-44 rounded-xl border border-slate-200 bg-white p-5"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

async function HubWithInitialData() {
  const initialBundle = await getCachedHubBundle();
  return <CommunityHubClient initialBundle={initialBundle} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<HubShellSkeleton />}>
      <HubWithInitialData />
    </Suspense>
  );
}
