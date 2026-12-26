import { Suspense } from "react";
import { CommunityHubClient } from "@/components/CommunityHubClient";
import { getCachedHubBundle } from "@/lib/hubServer";

async function HubWithInitialData() {
  const initialBundle = await getCachedHubBundle();
  return <CommunityHubClient initialBundle={initialBundle} />;
}

export default function HomePage() {
  return (
    <Suspense fallback={<CommunityHubClient initialBundle={null} />}>
      <HubWithInitialData />
    </Suspense>
  );
}
