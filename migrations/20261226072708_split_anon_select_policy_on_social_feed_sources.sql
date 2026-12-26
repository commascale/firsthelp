-- Migration #6: Split anon and authenticated SELECT policies on social_feed_sources
-- Prevents anon role from referencing private.is_verifier() (execute revoked from anon) during get_hub_bundle() calls.

drop policy if exists "social_feeds_public_select_active" on public.social_feed_sources;

create policy "social_feeds_anon_select_active" on public.social_feed_sources
  for select to anon
  using (is_active = true);

create policy "social_feeds_auth_select" on public.social_feed_sources
  for select to authenticated
  using (is_active = true or private.is_verifier());
