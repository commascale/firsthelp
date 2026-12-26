"use server";

import { revalidateTag } from "next/cache";

/**
 * Invalidates the server-side cached hub bundle after a verifier approves or updates a resource.
 */
export async function revalidateHubCache(): Promise<void> {
  revalidateTag("hub-bundle", "max");
}
