-- Migration #8: Region-scoped verifiers, instant Pause/Restore + Live Edit RPC, and SQL-enforced Sensitive-Listing Safety Checklist

-- 1. Region-scoping on verifier_profiles (empty arrays = all states / all counties within assigned states; admins always have national scope)
alter table public.verifier_profiles
  add column if not exists assigned_states text[] not null default array['MI']::text[],
  add column if not exists assigned_counties text[] not null default '{}'::text[];

-- 2. Support all US states on ingestion_submissions
alter table public.ingestion_submissions
  add column if not exists state text not null default 'MI' check (state ~ '^[A-Z]{2}$');

-- 3. Add first-class 'paused' status on resources & 'edited' / 'restored' audit actions on verification_logs
alter table public.resources
  drop constraint if exists resources_status_check;

alter table public.resources
  add constraint resources_status_check
  check (status in ('pending', 'verified', 'paused', 'expired', 'flagged'));

alter table public.verification_logs
  drop constraint if exists verification_logs_action_check;

alter table public.verification_logs
  add constraint verification_logs_action_check
  check (action in ('approved', 'verified_open', 'marked_paused', 'restored', 'edited', 'flagged_outdated'));

-- 4. Region-scoped moderation helper (never callable by anon)
create or replace function private.can_moderate_region(p_state text, p_county text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.verifier_profiles vp
    where vp.user_id = (select auth.uid())
      and (
        vp.role = 'admin'
        or (
          vp.role = 'verifier'
          and (
            coalesce(array_length(vp.assigned_states, 1), 0) = 0
            or upper(coalesce(p_state, 'MI')) = any(vp.assigned_states)
          )
          and (
            coalesce(array_length(vp.assigned_counties, 1), 0) = 0
            or coalesce(p_county, '') = any(vp.assigned_counties)
          )
        )
      )
  );
$$;

revoke execute on function private.can_moderate_region(text, text) from public, anon;
grant execute on function private.can_moderate_region(text, text) to authenticated;

-- 5. Scope resources & ingestion_submissions UPDATE policies to verifier's assigned region
drop policy if exists "resources_verifier_update" on public.resources;
create policy "resources_verifier_update" on public.resources
  for update to authenticated
  using (private.can_moderate_region(state, county))
  with check (
    private.can_moderate_region(state, county)
    and status in ('pending', 'verified', 'paused', 'expired', 'flagged')
  );

drop policy if exists "ingestion_verifier_update" on public.ingestion_submissions;
create policy "ingestion_verifier_update" on public.ingestion_submissions
  for update to authenticated
  using (private.can_moderate_region(state, county))
  with check (
    private.can_moderate_region(state, county)
    and moderation_status in ('pending', 'approved', 'rejected')
  );

-- 6. Upgrade approve_submission() with region check, confidential DV pin suppression, and SQL-enforced Sensitive-Listing Safety Checklist
drop function if exists public.approve_submission(bigint, double precision, double precision);

create or replace function public.approve_submission(
  p_submission_id bigint,
  p_lat double precision default null,
  p_lng double precision default null,
  p_is_confidential boolean default false,
  p_safety_checks_confirmed boolean default false
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_sub public.ingestion_submissions%rowtype;
  v_slug text;
  v_res_id bigint;
  v_source_url text;
  v_source_type text;
  v_final_lat double precision;
  v_final_lng double precision;
begin
  select * into v_sub
  from public.ingestion_submissions
  where id = p_submission_id
    and moderation_status = 'pending'
  for update;

  if not found then
    raise exception 'Pending submission % not found or already moderated', p_submission_id;
  end if;

  if not private.can_moderate_region(v_sub.state, v_sub.county) then
    raise exception 'Your verifier scope does not cover %, %', v_sub.county, v_sub.state using errcode = '42501';
  end if;

  if v_sub.category in ('housing', 'addiction') and not coalesce(p_safety_checks_confirmed, false) then
    raise exception 'Sensitive housing/addiction listings require the verifier safety checklist to be confirmed before publishing' using errcode = '22023';
  end if;

  v_slug := regexp_replace(lower(v_sub.org_name), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(both '-' from left(v_slug, 48)) || '-' || v_sub.id::text;
  v_source_url := case
    when v_sub.source_url is not null and v_sub.source_url ~ '^https?://[^\s@]+$' then v_sub.source_url
    else 'https://www.211.org/'
  end;
  v_source_type := case
    when v_sub.source_channel in ('instagram_caption', 'facebook_post', 'whatsapp_flyer', 'bluesky_feed', 'meta_partner_api') then 'social_flyer'
    when v_sub.input_type = 'municipal_url' then 'municipal'
    when v_sub.input_type in ('social_post', 'flyer_image') then 'social_flyer'
    else 'nonprofit_site'
  end;

  -- Never attach public coordinates to confidential DV shelters or private phone-only helplines
  if coalesce(p_is_confidential, false) then
    v_final_lat := null;
    v_final_lng := null;
  else
    v_final_lat := p_lat;
    v_final_lng := p_lng;
  end if;

  insert into public.resources (
    slug, org_name, category, address, city, county, state, lat, lng, is_confidential_location,
    phone, website_url, source_url, source_type, hours_summary,
    is_free, no_id_required, walk_in, languages_spoken,
    is_event, event_starts_at, event_ends_at,
    status, last_verified_at, created_by
  ) values (
    v_slug,
    v_sub.org_name,
    v_sub.category,
    case
      when coalesce(p_is_confidential, false) then v_sub.city || ', ' || v_sub.state || ' (Confidential — call for location)'
      else coalesce(nullif(trim(v_sub.address), ''), v_sub.city || ', ' || v_sub.state)
    end,
    v_sub.city,
    coalesce(nullif(trim(v_sub.county), ''), 'Regional'),
    upper(coalesce(nullif(trim(v_sub.state), ''), 'MI')),
    v_final_lat,
    v_final_lng,
    coalesce(p_is_confidential, false),
    v_sub.phone,
    v_sub.source_url,
    v_source_url,
    v_source_type,
    coalesce(nullif(trim(v_sub.hours_summary), ''), 'Check official source for hours'),
    v_sub.is_free,
    v_sub.no_id_required,
    v_sub.walk_in,
    case when coalesce(array_length(v_sub.languages_spoken, 1), 0) > 0 then v_sub.languages_spoken else array['en']::text[] end,
    v_sub.is_event,
    v_sub.event_starts_at,
    v_sub.event_ends_at,
    'verified',
    now(),
    (select auth.uid())
  )
  returning id into v_res_id;

  insert into public.resource_translations (
    resource_id, lang, title, plain_summary, what_to_bring, how_to_start_steps
  ) values (
    v_res_id,
    'en',
    v_sub.org_name,
    v_sub.raw_text,
    case when v_sub.no_id_required then 'No ID required.' else 'Check official source for required documents.' end,
    jsonb_build_array(
      case when v_sub.phone is not null then 'Call ' || v_sub.phone || ' or contact ' || v_sub.org_name else 'Visit ' || coalesce(nullif(trim(v_sub.address), ''), v_sub.city) end,
      'Hours: ' || coalesce(nullif(trim(v_sub.hours_summary), ''), 'Check official source')
    )
  );

  update public.ingestion_submissions
  set moderation_status = 'approved',
      published_resource_id = v_res_id
  where id = v_sub.id;

  insert into public.verification_logs (resource_id, verifier_user_id, action, note)
  values (
    v_res_id,
    (select auth.uid()),
    'approved',
    'Approved from submission #' || v_sub.id::text || ' (' || v_sub.source_channel || ')'
      || case when coalesce(p_is_confidential, false) then ' [confidential location]' else '' end
  );

  return v_res_id;
end;
$$;

revoke execute on function public.approve_submission(bigint, double precision, double precision, boolean, boolean) from public, anon;
grant execute on function public.approve_submission(bigint, double precision, double precision, boolean, boolean) to authenticated;

-- 7. Live Edit & Instant Pause/Restore RPC with immutable audit trail
create or replace function public.update_resource_moderation(
  p_resource_id bigint,
  p_status text default null,
  p_hours_summary text default null,
  p_phone text default null,
  p_address text default null,
  p_is_confidential boolean default null,
  p_note text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_res public.resources%rowtype;
  v_next_status text;
  v_next_conf boolean;
  v_action text;
begin
  select * into v_res
  from public.resources
  where id = p_resource_id
  for update;

  if not found then
    raise exception 'Resource % not found', p_resource_id;
  end if;

  if not private.can_moderate_region(v_res.state, v_res.county) then
    raise exception 'Your verifier scope does not cover %, %', v_res.county, v_res.state using errcode = '42501';
  end if;

  v_next_status := coalesce(nullif(trim(p_status), ''), v_res.status);
  if v_next_status not in ('verified', 'paused', 'flagged', 'expired') then
    raise exception 'Invalid moderation status %', v_next_status using errcode = '22023';
  end if;

  v_next_conf := coalesce(p_is_confidential, v_res.is_confidential_location);

  update public.resources
  set
    status = v_next_status,
    hours_summary = coalesce(nullif(trim(p_hours_summary), ''), hours_summary),
    phone = case when p_phone is null then phone else nullif(trim(p_phone), '') end,
    address = coalesce(nullif(trim(p_address), ''), address),
    is_confidential_location = v_next_conf,
    lat = case when v_next_conf then null else lat end,
    lng = case when v_next_conf then null else lng end,
    last_verified_at = case when v_next_status = 'verified' then now() else last_verified_at end
  where id = p_resource_id;

  v_action := case
    when v_next_status = 'paused' and v_res.status <> 'paused' then 'marked_paused'
    when v_next_status = 'verified' and v_res.status = 'paused' then 'restored'
    else 'edited'
  end;

  insert into public.verification_logs (resource_id, verifier_user_id, action, note)
  values (
    p_resource_id,
    (select auth.uid()),
    v_action,
    coalesce(nullif(trim(p_note), ''), 'Updated via Verifier Portal (' || v_action || ')')
  );
end;
$$;

revoke execute on function public.update_resource_moderation(bigint, text, text, text, text, boolean, text) from public, anon;
grant execute on function public.update_resource_moderation(bigint, text, text, text, text, boolean, text) to authenticated;
