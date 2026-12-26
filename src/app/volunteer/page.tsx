import { Suspense } from "react";
import { getCachedHubBundle } from "@/lib/hubServer";
import { VolunteerSignupClient } from "@/components/VolunteerSignupClient";

async function VolunteerLoader() {
  const bundle = await getCachedHubBundle();
  return <VolunteerSignupClient bundle={bundle} />;
}

export default function VolunteerPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-12 text-center text-sm text-slate-600">
          Loading volunteer sign-up...
        </div>
      }
    >
      <VolunteerLoader />
    </Suspense>
  );
}
