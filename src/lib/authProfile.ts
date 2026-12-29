import type { VerifierProfileRow } from "@/lib/backend";

export const PENDING_PROFILE_STORAGE_KEY = "firsthelp_pending_profile_v1";

export interface PendingProfileDraft {
  email?: string;
  displayName?: string;
  organization?: string;
}

export interface BasicSessionUser {
  id: string;
  email?: string;
  name?: string;
}

export function savePendingProfileDraft(draft: PendingProfileDraft) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PENDING_PROFILE_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota / private-mode restrictions
  }
}

function consumePendingProfileDraft(userEmail?: string): PendingProfileDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PENDING_PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingProfileDraft;
    window.localStorage.removeItem(PENDING_PROFILE_STORAGE_KEY);
    if (
      parsed.email &&
      userEmail &&
      parsed.email.trim().toLowerCase() !== userEmail.trim().toLowerCase()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Loads the authenticated user's `verifier_profiles` row, automatically creating
 * a default `contributor` row on first passwordless magic-link sign-in.
 */
export async function ensureVerifierProfile(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  backend: any,
  sessionUser: BasicSessionUser,
  includeScopeColumns = false
): Promise<VerifierProfileRow | null> {
  const selectCols = includeScopeColumns
    ? "user_id, display_name, organization, role, assigned_states, assigned_counties, created_at"
    : "user_id, display_name, organization, role, created_at";

  const existingRes = await backend
    .from("verifier_profiles")
    .select(selectCols)
    .eq("user_id", sessionUser.id)
    .maybeSingle();

  if (!existingRes.error && existingRes.data) {
    // Clear any stale draft if the profile already exists
    consumePendingProfileDraft(sessionUser.email);
    return existingRes.data as VerifierProfileRow;
  }

  const draft = consumePendingProfileDraft(sessionUser.email);
  const fallbackName =
    draft?.displayName?.trim() ||
    sessionUser.name?.trim() ||
    (sessionUser.email ? sessionUser.email.split("@")[0] : "") ||
    "Community Member";

  const insertRes = await backend
    .from("verifier_profiles")
    .insert({
      user_id: sessionUser.id,
      display_name: fallbackName.slice(0, 120),
      organization: (draft?.organization ?? "").trim().slice(0, 160),
      role: "contributor",
    })
    .select(selectCols)
    .single();

  if (!insertRes.error && insertRes.data) {
    return insertRes.data as VerifierProfileRow;
  }

  // Handle concurrent tab race if another tab inserted the row first
  const retryRes = await backend
    .from("verifier_profiles")
    .select(selectCols)
    .eq("user_id", sessionUser.id)
    .maybeSingle();

  return (!retryRes.error ? retryRes.data ?? null : null) as VerifierProfileRow | null;
}
