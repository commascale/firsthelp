import { cacheLife, cacheTag } from "next/cache";
import { createClientFromEnv } from "@aws-amplifygen3/backend-client-js";
import type { LangCode } from "./config";
import type { HubBundle } from "./backend";

async function loadHubBundleCached(lang: LangCode): Promise<HubBundle> {
  "use cache";
  cacheTag("hub-bundle");
  cacheLife({ stale: 60, revalidate: 60, expire: 3600 });

  const backend = createClientFromEnv();
  const { data, error } = await backend.rpc("get_hub_bundle", { p_lang: lang });
  if (error || !data || !Array.isArray((data as HubBundle).resources)) {
    throw new Error(error?.message ?? "Hub bundle unavailable");
  }
  return data as HubBundle;
}

/**
 * Server-side cached hub loader (scoped per language so payload stays compact at national scale).
 * Throws inside `"use cache"` on transient failures so `null` is NEVER cached for 60s–1h,
 * while safely returning `null` to Server Components when runtime env is absent (e.g., local build).
 */
export async function getCachedHubBundle(lang: LangCode = "en"): Promise<HubBundle | null> {
  const urlKey = "AMPLIFY_BACKEND_URL";
  const pubKey = "AMPLIFY_BACKEND_PUBLISHABLE_KEY";
  if (!process.env[urlKey] || !process.env[pubKey]) {
    return null;
  }

  try {
    return await loadHubBundleCached(lang);
  } catch {
    return null;
  }
}
