-- Migration #24: Fast First Load — slim get_hub_bundle() (~9x smaller JSON) + dedicated get_location_facets() RPC
-- Cuts initial HTML payload from ~869 KB to ~140 KB by moving 3,338 location_facets to a lazy CDN-cached endpoint.

create or replace function public.get_location_facets()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce((
    select jsonb_agg(
      jsonb_build_object('s', state, 'co', county, 'ci', city, 'n', cnt)
      order by state asc, county asc, city asc
    )
    from (
      select state, county, city, count(*)::int as cnt
      from public.resources
      where status = 'verified'
        and (is_event = false or event_ends_at is null or event_ends_at > now())
      group by state, county, city
    ) f
  ), '[]'::jsonb);
$$;

grant execute on function public.get_location_facets() to anon, authenticated;

create or replace function public.get_hub_bundle(p_lang text default 'en')
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with req as (
    select case
      when p_lang in ('en', 'ar', 'es', 'bs', 'bn') then p_lang
      else 'en'
    end as lang
  ),
  active_res as (
    select r.*
    from public.resources r
    where r.status = 'verified'
      and (r.is_event = false or r.event_ends_at is null or r.event_ends_at > now())
  ),
  featured_res as (
    select *
    from active_res
    order by
      is_event desc,
      case when phone is not null then 0 else 1 end asc,
      case hud_need_tier when 'high_priority' then 0 when 'elevated' then 1 else 2 end asc,
      id asc
    limit 24
  )
  select jsonb_build_object(
    'stats', (
      select jsonb_build_object(
        'total_resources', count(*),
        'state_count', count(distinct state),
        'county_count', count(distinct (state || '|' || lower(county))),
        'municipality_count', count(distinct (state || '|' || lower(city))),
        'zip_count', count(distinct substring(address from '\m\d{5}\M')),
        'hud_high_need_count', count(*) filter (where hud_need_tier = 'high_priority'),
        'irs_ein_count', count(*) filter (where irs_ein is not null),
        'faith_based_count', count(*) filter (where is_faith_based),
        'active_events_count', count(*) filter (where is_event)
      )
      from active_res
    ),
    'location_facets', '[]'::jsonb,
    'resources', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id, 'slug', r.slug, 'org_name', r.org_name, 'category', r.category,
          'address', r.address, 'city', r.city, 'county', r.county, 'state', r.state,
          'lat', r.lat, 'lng', r.lng, 'is_confidential_location', r.is_confidential_location,
          'recently_reported', r.recently_reported, 'irs_ein', r.irs_ein,
          'irs_ntee_code', r.irs_ntee_code, 'is_faith_based', r.is_faith_based,
          'hud_need_tier', r.hud_need_tier, 'hud_need_note', r.hud_need_note,
          'live_status', r.live_status, 'live_status_note', r.live_status_note,
          'phone', r.phone, 'website_url', r.website_url, 'source_url', r.source_url,
          'source_type', r.source_type, 'hours_summary', r.hours_summary,
          'is_free', r.is_free, 'no_id_required', r.no_id_required, 'walk_in', r.walk_in,
          'languages_spoken', r.languages_spoken, 'is_event', r.is_event,
          'event_starts_at', r.event_starts_at, 'event_ends_at', r.event_ends_at,
          'status', r.status, 'last_verified_at', r.last_verified_at
        )
        order by
          r.is_event desc,
          case when r.phone is not null then 0 else 1 end asc,
          case r.hud_need_tier when 'high_priority' then 0 when 'elevated' then 1 else 2 end asc,
          r.id asc
      )
      from featured_res r
    ), '[]'::jsonb),
    'translations', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', rt.id, 'resource_id', rt.resource_id, 'lang', rt.lang,
          'title', rt.title, 'plain_summary', rt.plain_summary,
          'what_to_bring', rt.what_to_bring, 'how_to_start_steps', rt.how_to_start_steps
        )
      )
      from public.resource_translations rt
      join featured_res r on r.id = rt.resource_id
      cross join req
      where rt.lang = req.lang
    ), '[]'::jsonb),
    'starter_paths', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', sp.id, 'slug', sp.slug, 'category', sp.category, 'sort_order', sp.sort_order)
        order by sp.sort_order asc
      )
      from public.starter_paths sp
    ), '[]'::jsonb),
    'starter_path_translations', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', spt.id, 'starter_path_id', spt.starter_path_id, 'lang', spt.lang, 'title', spt.title, 'subtitle', spt.subtitle, 'steps_json', spt.steps_json)
      )
      from public.starter_path_translations spt
    ), '[]'::jsonb),
    'municipalities', '[]'::jsonb,
    'social_feed_sources', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id, 'name', s.name, 'platform', s.platform, 'handle_or_url', s.handle_or_url,
          'county', s.county, 'default_category', s.default_category, 'description', s.description,
          'is_active', s.is_active, 'last_synced_at', s.last_synced_at,
          'last_sync_status', s.last_sync_status, 'items_imported', s.items_imported
        )
        order by s.id asc
      )
      from public.social_feed_sources s
      where s.is_active = true
    ), '[]'::jsonb),
    'recent_worker_runs', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', w.id, 'trigger_source', w.trigger_source, 'jobs_run', w.jobs_run,
          'feeds_scanned', w.feeds_scanned, 'posts_queued', w.posts_queued,
          'links_checked', w.links_checked, 'broken_links_found', w.broken_links_found,
          'irs_candidates_queued', w.irs_candidates_queued, 'status', w.status,
          'summary', w.summary, 'duration_ms', w.duration_ms, 'created_at', w.created_at
        )
        order by w.created_at desc
      )
      from (select * from public.worker_runs order by created_at desc limit 5) w
    ), '[]'::jsonb)
  );
$$;

grant execute on function public.get_hub_bundle(text) to anon, authenticated;
