-- Migration #19: Live Nonprofit Operational Status (Open as scheduled / High demand / Limited today)
-- Enables verified nonprofit staff & regional verifiers to update real-time availability with full RLS safety.

alter table public.resources
  add column if not exists live_status text not null default 'normal'
    check (live_status in ('normal', 'high_demand', 'limited_today')),
  add column if not exists live_status_note text
    check (live_status_note is null or char_length(live_status_note) <= 220),
  add column if not exists live_status_updated_at timestamptz;

-- Allow authorized regional verifiers/admins to update real-time operational status safely via RPC
create or replace function public.update_resource_live_status(
  p_resource_id bigint,
  p_live_status text,
  p_live_status_note text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid text;
  v_res public.resources%rowtype;
begin
  v_uid := (select auth.uid());
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_live_status not in ('normal', 'high_demand', 'limited_today') then
    raise exception 'Invalid live_status value';
  end if;

  select * into v_res from public.resources where id = p_resource_id;
  if not found then
    raise exception 'Resource not found';
  end if;

  if not private.can_moderate_region(v_res.state, v_res.county) then
    raise exception 'Not authorized to update live status for this region';
  end if;

  update public.resources
  set
    live_status = p_live_status,
    live_status_note = nullif(trim(coalesce(p_live_status_note, '')), ''),
    live_status_updated_at = now(),
    last_verified_at = now()
  where id = p_resource_id;

  return jsonb_build_object(
    'ok', true,
    'resource_id', p_resource_id,
    'live_status', p_live_status
  );
end;
$$;

grant execute on function public.update_resource_live_status(bigint, text, text) to authenticated;

-- Include live_status & live_status_note in get_hub_bundle() and query_directory_resources()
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
    limit 80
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
    'location_facets', coalesce((
      select jsonb_agg(
        jsonb_build_object('s', state, 'co', county, 'ci', city, 'n', cnt)
        order by state asc, county asc, city asc
      )
      from (
        select state, county, city, count(*)::int as cnt
        from active_res
        group by state, county, city
      ) f
    ), '[]'::jsonb),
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

create or replace function public.query_directory_resources(
  p_lang text default 'en',
  p_states text[] default null,
  p_counties text[] default null,
  p_cities text[] default null,
  p_category text default null,
  p_query text default null,
  p_no_id boolean default false,
  p_walk_in boolean default false,
  p_free boolean default false,
  p_hud boolean default false,
  p_events boolean default false,
  p_ids bigint[] default null,
  p_limit int default 48,
  p_offset int default 0,
  p_lat double precision default null,
  p_lng double precision default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with req as (
    select
      case when p_lang in ('en', 'ar', 'es', 'bs', 'bn') then p_lang else 'en' end as lang,
      nullif(trim(coalesce(p_query, '')), '') as q,
      greatest(1, least(coalesce(p_limit, 48), 200)) as lim,
      greatest(0, coalesce(p_offset, 0)) as off,
      (p_lat is not null and p_lng is not null) as has_geo
  ),
  filtered as (
    select
      r.*,
      case
        when req.has_geo and r.lat is not null and r.lng is not null then
          round((
            3958.8 * 2 * asin(
              sqrt(
                least(
                  1.0,
                  power(sin(radians((r.lat - p_lat) / 2.0)), 2) +
                  cos(radians(p_lat)) * cos(radians(r.lat)) *
                  power(sin(radians((r.lng - p_lng) / 2.0)), 2)
                )
              )
            )
          )::numeric, 1)::double precision
        else null
      end as distance_miles
    from public.resources r
    cross join req
    where r.status = 'verified'
      and (r.is_event = false or r.event_ends_at is null or r.event_ends_at > now())
      and (p_ids is null or cardinality(p_ids) = 0 or r.id = any(p_ids))
      and (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
      and (p_counties is null or cardinality(p_counties) = 0 or r.county = any(p_counties))
      and (p_cities is null or cardinality(p_cities) = 0 or r.city = any(p_cities))
      and (p_category is null or p_category = 'all' or r.category = p_category)
      and (not coalesce(p_no_id, false) or r.no_id_required = true)
      and (not coalesce(p_walk_in, false) or r.walk_in = true)
      and (not coalesce(p_free, false) or r.is_free = true)
      and (not coalesce(p_hud, false) or r.hud_need_tier = 'high_priority')
      and (not coalesce(p_events, false) or r.is_event = true)
      and (
        req.q is null
        or r.org_name ilike '%' || req.q || '%'
        or r.city ilike '%' || req.q || '%'
        or r.county ilike '%' || req.q || '%'
        or r.state ilike req.q
        or r.address ilike '%' || req.q || '%'
        or coalesce(r.irs_ein, '') ilike '%' || req.q || '%'
        or coalesce(r.hud_need_note, '') ilike '%' || req.q || '%'
        or exists (
          select 1 from public.resource_translations rt
          where rt.resource_id = r.id
            and rt.lang = req.lang
            and (rt.title ilike '%' || req.q || '%' or rt.plain_summary ilike '%' || req.q || '%')
        )
      )
  ),
  paged as (
    select *
    from filtered
    order by
      case when (select has_geo from req) then coalesce(distance_miles, 99999.0) else 0 end asc,
      is_event desc,
      case when phone is not null then 0 else 1 end asc,
      case hud_need_tier when 'high_priority' then 0 when 'elevated' then 1 else 2 end asc,
      id asc
    limit (select lim from req)
    offset (select off from req)
  )
  select jsonb_build_object(
    'total_count', (select count(*) from filtered),
    'resources', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id, 'slug', r.slug, 'org_name', r.org_name, 'category', r.category,
          'address', r.address, 'city', r.city, 'county', r.county, 'state', r.state,
          'lat', r.lat, 'lng', r.lng, 'distance_miles', r.distance_miles,
          'is_confidential_location', r.is_confidential_location,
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
          case when (select has_geo from req) then coalesce(r.distance_miles, 99999.0) else 0 end asc,
          r.is_event desc,
          case when r.phone is not null then 0 else 1 end asc,
          case r.hud_need_tier when 'high_priority' then 0 when 'elevated' then 1 else 2 end asc,
          r.id asc
      )
      from paged r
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
      join paged r on r.id = rt.resource_id
      cross join req
      where rt.lang = req.lang
    ), '[]'::jsonb)
  );
$$;
