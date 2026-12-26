-- Migration #9: Structured Content Reports & Server-Side Auto-Moderation Engine

-- 1. Track recent freshness notices directly on resources (cleared automatically on verifier confirmation/dismissal)
alter table public.resources
  add column if not exists recently_reported boolean not null default false;

-- 2. Add auto-moderation screening metadata to ingestion_submissions
alter table public.ingestion_submissions
  add column if not exists auto_mod_score integer not null default 0 check (auto_mod_score between 0 and 100),
  add column if not exists auto_mod_verdict text not null default 'clean' check (auto_mod_verdict in ('clean', 'needs_attention', 'quarantined')),
  add column if not exists auto_mod_signals jsonb not null default '[]'::jsonb;

-- 3. Add 'auto_paused' to verification_logs audit actions
alter table public.verification_logs
  drop constraint if exists verification_logs_action_check;

alter table public.verification_logs
  add constraint verification_logs_action_check
  check (action in ('approved', 'verified_open', 'marked_paused', 'auto_paused', 'restored', 'edited', 'flagged_outdated'));

-- 4. Content Reports table (written exclusively by server-side Auto-Moderation Engine via service_role; read/resolved by verifiers)
create table if not exists public.content_reports (
  id bigint generated always as identity primary key,
  resource_id bigint not null references public.resources(id) on delete cascade,
  reason text not null check (reason in (
    'wrong_hours_or_closed',
    'wrong_phone_or_link',
    'confidential_address_exposed',
    'scam_or_charging_money',
    'harmful_or_inappropriate'
  )),
  details text not null default '' check (char_length(details) <= 500),
  reporter_hash text not null check (char_length(reporter_hash) between 8 and 128),
  lang text not null default 'en' check (lang in ('en', 'ar', 'es', 'bs', 'bn')),
  engine_risk_score integer not null default 0 check (engine_risk_score between 0 and 100),
  engine_verdict text not null default 'watch_verify' check (engine_verdict in (
    'watch_verify',
    'escalate_priority',
    'auto_paused',
    'duplicate_ignored'
  )),
  engine_signals jsonb not null default '[]'::jsonb,
  url_check_status integer,
  resolution_status text not null default 'open' check (resolution_status in (
    'open',
    'dismissed',
    'resolved_paused',
    'resolved_edited'
  )),
  resolved_by text references auth."user"(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists content_reports_resource_idx
  on public.content_reports (resource_id, created_at desc);

create index if not exists content_reports_resolution_idx
  on public.content_reports (resolution_status, engine_risk_score desc, created_at desc);

create index if not exists content_reports_resolved_by_idx
  on public.content_reports (resolved_by);

create index if not exists content_reports_dedup_idx
  on public.content_reports (resource_id, reporter_hash, created_at desc);

alter table public.content_reports enable row level security;

-- Strictly zero anon table access (all public reports go through /api/moderation/report)
revoke all on public.content_reports from anon;

create policy "content_reports_verifier_select" on public.content_reports
  for select to authenticated
  using (private.is_verifier());

create policy "content_reports_verifier_update" on public.content_reports
  for update to authenticated
  using (private.is_verifier())
  with check (private.is_verifier());

grant select, update on public.content_reports to authenticated;

-- 5. Include recently_reported in get_hub_bundle() for subtle call-ahead notices (zero reporter PII)
create or replace function public.get_hub_bundle()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'resources', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'slug', r.slug,
          'org_name', r.org_name,
          'category', r.category,
          'address', r.address,
          'city', r.city,
          'county', r.county,
          'state', r.state,
          'lat', r.lat,
          'lng', r.lng,
          'is_confidential_location', r.is_confidential_location,
          'recently_reported', r.recently_reported,
          'phone', r.phone,
          'website_url', r.website_url,
          'source_url', r.source_url,
          'source_type', r.source_type,
          'hours_summary', r.hours_summary,
          'is_free', r.is_free,
          'no_id_required', r.no_id_required,
          'walk_in', r.walk_in,
          'languages_spoken', r.languages_spoken,
          'is_event', r.is_event,
          'event_starts_at', r.event_starts_at,
          'event_ends_at', r.event_ends_at,
          'status', r.status,
          'last_verified_at', r.last_verified_at
        )
        order by r.is_event desc, r.id asc
      )
      from public.resources r
      where r.status = 'verified'
        and (r.is_event = false or r.event_ends_at is null or r.event_ends_at > now())
    ), '[]'::jsonb),
    'translations', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', rt.id,
          'resource_id', rt.resource_id,
          'lang', rt.lang,
          'title', rt.title,
          'plain_summary', rt.plain_summary,
          'what_to_bring', rt.what_to_bring,
          'how_to_start_steps', rt.how_to_start_steps
        )
      )
      from public.resource_translations rt
      join public.resources r on r.id = rt.resource_id
      where r.status = 'verified'
        and (r.is_event = false or r.event_ends_at is null or r.event_ends_at > now())
    ), '[]'::jsonb),
    'starter_paths', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', sp.id,
          'slug', sp.slug,
          'category', sp.category,
          'sort_order', sp.sort_order
        )
        order by sp.sort_order asc
      )
      from public.starter_paths sp
    ), '[]'::jsonb),
    'starter_path_translations', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', spt.id,
          'starter_path_id', spt.starter_path_id,
          'lang', spt.lang,
          'title', spt.title,
          'subtitle', spt.subtitle,
          'steps_json', spt.steps_json
        )
      )
      from public.starter_path_translations spt
    ), '[]'::jsonb),
    'municipalities', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', m.id,
          'slug', m.slug,
          'name', m.name,
          'county', m.county,
          'state', m.state,
          'zip_prefixes', m.zip_prefixes
        )
        order by m.name asc
      )
      from public.municipalities m
    ), '[]'::jsonb),
    'social_feed_sources', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'name', s.name,
          'platform', s.platform,
          'handle_or_url', s.handle_or_url,
          'county', s.county,
          'default_category', s.default_category,
          'description', s.description,
          'is_active', s.is_active,
          'last_synced_at', s.last_synced_at,
          'last_sync_status', s.last_sync_status,
          'items_imported', s.items_imported
        )
        order by s.id asc
      )
      from public.social_feed_sources s
      where s.is_active = true
    ), '[]'::jsonb)
  );
$$;

-- 6. Clear recently_reported automatically when a verifier confirms/updates/restores a listing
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
    recently_reported = case when v_next_status = 'verified' then false else recently_reported end,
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

-- 7. Region-scoped RPC for verifiers to resolve open content reports cleanly
create or replace function public.resolve_content_report(
  p_report_id bigint,
  p_action text,
  p_note text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_report public.content_reports%rowtype;
  v_res public.resources%rowtype;
begin
  select * into v_report
  from public.content_reports
  where id = p_report_id
  for update;

  if not found then
    raise exception 'Report % not found', p_report_id;
  end if;

  select * into v_res
  from public.resources
  where id = v_report.resource_id
  for update;

  if not found then
    raise exception 'Resource % not found', v_report.resource_id;
  end if;

  if not private.can_moderate_region(v_res.state, v_res.county) then
    raise exception 'Your verifier scope does not cover %, %', v_res.county, v_res.state using errcode = '42501';
  end if;

  if p_action = 'dismiss' then
    update public.content_reports
    set resolution_status = 'dismissed',
        resolved_by = (select auth.uid()),
        resolved_at = now()
    where resource_id = v_res.id
      and resolution_status = 'open';

    update public.resources
    set status = 'verified',
        recently_reported = false,
        last_verified_at = now()
    where id = v_res.id;

    insert into public.verification_logs (resource_id, verifier_user_id, action, note)
    values (
      v_res.id,
      (select auth.uid()),
      'verified_open',
      coalesce(nullif(trim(p_note), ''), 'Report #' || v_report.id::text || ' reviewed & dismissed — confirmed live')
    );
  elsif p_action = 'pause' then
    update public.content_reports
    set resolution_status = 'resolved_paused',
        resolved_by = (select auth.uid()),
        resolved_at = now()
    where resource_id = v_res.id
      and resolution_status = 'open';

    update public.resources
    set status = 'paused',
        recently_reported = false
    where id = v_res.id;

    insert into public.verification_logs (resource_id, verifier_user_id, action, note)
    values (
      v_res.id,
      (select auth.uid()),
      'marked_paused',
      coalesce(nullif(trim(p_note), ''), 'Paused following content report #' || v_report.id::text)
    );
  else
    raise exception 'Invalid resolution action: %', p_action using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.resolve_content_report(bigint, text, text) from public, anon;
grant execute on function public.resolve_content_report(bigint, text, text) to authenticated;
