-- Migration #12: Autonomous Ingestion Worker Runs audit log & national HUD/IRS discovery feed source

create table if not exists public.worker_runs (
  id bigint generated always as identity primary key,
  trigger_source text not null check (trigger_source in ('cron_schedule', 'manual_verifier', 'cli_worker')),
  jobs_run text[] not null default '{}'::text[],
  feeds_scanned integer not null default 0,
  posts_queued integer not null default 0,
  links_checked integer not null default 0,
  broken_links_found integer not null default 0,
  irs_candidates_queued integer not null default 0,
  status text not null default 'ok' check (status in ('ok', 'partial', 'error')),
  summary text not null default '' check (char_length(summary) <= 400),
  duration_ms integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists worker_runs_created_idx
  on public.worker_runs (created_at desc);

alter table public.worker_runs enable row level security;

-- Public operational transparency (zero PII); writes are restricted strictly to server-side AWS SigV4 service_role
create policy "worker_runs_public_select" on public.worker_runs
  for select to anon, authenticated
  using (status in ('ok', 'partial', 'error'));

grant select on public.worker_runs to anon, authenticated;

-- Register the automated 50-state IRS 501(c)(3) HUD High-Need discovery pipeline as an active civic feed
insert into public.social_feed_sources (
  name, platform, handle_or_url, county, default_category, description, is_active, last_sync_status
) values (
  'IRS 501(c)(3) Exempt Organizations — 50-State HUD High-Need Sweep',
  'rss',
  'https://projects.propublica.org/nonprofits/api/v2/search.json',
  'Regional',
  'food',
  'Scheduled 6-hour background worker rotating through HUD High-Need states to discover newly verified 501(c)(3) food pantries, clinics, shelters, and legal aid.',
  true,
  'active'
)
on conflict (handle_or_url) do nothing;

-- Include latest 5 worker_runs in get_hub_bundle() for /sources transparency (zero extra round-trip)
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
          'irs_ein', r.irs_ein,
          'irs_ntee_code', r.irs_ntee_code,
          'is_faith_based', r.is_faith_based,
          'hud_need_tier', r.hud_need_tier,
          'hud_need_note', r.hud_need_note,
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
        order by
          r.is_event desc,
          case r.hud_need_tier when 'high_priority' then 0 when 'elevated' then 1 else 2 end asc,
          r.id asc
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
    ), '[]'::jsonb),
    'recent_worker_runs', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', w.id,
          'trigger_source', w.trigger_source,
          'jobs_run', w.jobs_run,
          'feeds_scanned', w.feeds_scanned,
          'posts_queued', w.posts_queued,
          'links_checked', w.links_checked,
          'broken_links_found', w.broken_links_found,
          'irs_candidates_queued', w.irs_candidates_queued,
          'status', w.status,
          'summary', w.summary,
          'duration_ms', w.duration_ms,
          'created_at', w.created_at
        )
        order by w.created_at desc
      )
      from (
        select *
        from public.worker_runs
        order by created_at desc
        limit 5
      ) w
    ), '[]'::jsonb)
  );
$$;
