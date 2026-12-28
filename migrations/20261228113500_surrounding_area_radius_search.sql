-- Migration #21: Automatic Surrounding-Area Radius Search (10 / 25 / 50 mi / Exact city)
-- Resolves any U.S. city or 5-digit ZIP inside Serverless PostgreSQL 17 ($0 external API)
-- and includes nearby surrounding municipalities sorted by Haversine mile distance.

create index if not exists resources_city_lower_state_idx
  on public.resources (lower(city), upper(state));

drop function if exists public.query_directory_resources(
  text, text[], text[], text[], text, text, boolean, boolean, boolean, boolean, boolean, bigint[], int, int, double precision, double precision
);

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
  p_lng double precision default null,
  p_radius_miles double precision default 25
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
      greatest(0.0, least(coalesce(p_radius_miles, 25.0), 150.0)) as rad,
      (p_lat is not null and p_lng is not null) as has_explicit_geo
  ),
  parsed_q as (
    select
      req.q,
      (req.q is not null and req.q ~ '^[0-9]{5}$') as is_zip,
      case
        when req.q is not null and req.q ~ '^[a-zA-Z][a-zA-Z[:space:]\.\-'']{1,45}(,[[:space:]]*[a-zA-Z]{2})?$'
        then trim(split_part(req.q, ',', 1))
        else null
      end as q_city,
      case
        when req.q is not null and req.q ~ '^[a-zA-Z][a-zA-Z[:space:]\.\-'']{1,45},[[:space:]]*[a-zA-Z]{2}$'
        then upper(trim(split_part(req.q, ',', 2)))
        else null
      end as q_state
    from req
  ),
  city_filter_anchor as (
    select
      'city_radius'::text as mode,
      r.city,
      upper(r.state) as state,
      (r.city || ', ' || upper(r.state)) as label,
      avg(r.lat)::double precision as lat,
      avg(r.lng)::double precision as lng
    from public.resources r
    cross join req
    where req.rad > 0
      and p_cities is not null
      and cardinality(p_cities) = 1
      and r.status = 'verified'
      and r.lat is not null
      and r.lng is not null
      and lower(r.city) = lower(p_cities[1])
      and (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
      and (p_counties is null or cardinality(p_counties) = 0 or r.county = any(p_counties))
    group by r.city, upper(r.state)
    order by count(*) desc
    limit 1
  ),
  zip_query_anchor as (
    select
      'query_radius'::text as mode,
      r.city,
      upper(r.state) as state,
      ('ZIP ' || pq.q || ' · ' || r.city || ', ' || upper(r.state)) as label,
      avg(r.lat)::double precision as lat,
      avg(r.lng)::double precision as lng
    from public.resources r
    cross join req
    cross join parsed_q pq
    where req.rad > 0
      and (p_cities is null or cardinality(p_cities) = 0)
      and pq.is_zip
      and r.status = 'verified'
      and r.lat is not null
      and r.lng is not null
      and (
        r.address ilike '%' || pq.q || '%'
        or exists (
          select 1 from public.municipalities m
          where m.zip_prefixes @> array[pq.q]::text[]
            and lower(m.name) = lower(r.city)
            and upper(m.state) = upper(r.state)
        )
      )
    group by r.city, upper(r.state), pq.q
    order by count(*) desc
    limit 1
  ),
  city_query_anchor as (
    select
      'query_radius'::text as mode,
      r.city,
      upper(r.state) as state,
      (r.city || ', ' || upper(r.state)) as label,
      avg(r.lat)::double precision as lat,
      avg(r.lng)::double precision as lng
    from public.resources r
    cross join req
    cross join parsed_q pq
    where req.rad > 0
      and (p_cities is null or cardinality(p_cities) = 0)
      and not pq.is_zip
      and pq.q_city is not null
      and r.status = 'verified'
      and r.lat is not null
      and r.lng is not null
      and lower(r.city) = lower(pq.q_city)
      and (pq.q_state is null or upper(r.state) = pq.q_state)
      and (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
    group by r.city, upper(r.state)
    order by count(*) desc
    limit 1
  ),
  anchor as (
    select
      coalesce(cfa.mode, zqa.mode, cqa.mode, case when req.has_explicit_geo then 'geo_sort' else 'none' end) as mode,
      coalesce(cfa.city, zqa.city, cqa.city) as city,
      coalesce(cfa.state, zqa.state, cqa.state) as state,
      coalesce(cfa.label, zqa.label, cqa.label) as label,
      coalesce(cfa.lat, zqa.lat, cqa.lat, p_lat) as lat,
      coalesce(cfa.lng, zqa.lng, cqa.lng, p_lng) as lng,
      req.rad as radius_miles
    from req
    left join city_filter_anchor cfa on true
    left join zip_query_anchor zqa on cfa.mode is null
    left join city_query_anchor cqa on cfa.mode is null and zqa.mode is null
  ),
  scored as (
    select
      r.*,
      case
        when a.lat is not null and a.lng is not null and r.lat is not null and r.lng is not null then
          round((
            3958.8 * 2 * asin(
              sqrt(
                least(
                  1.0,
                  power(sin(radians((r.lat - a.lat) / 2.0)), 2) +
                  cos(radians(a.lat)) * cos(radians(r.lat)) *
                  power(sin(radians((r.lng - a.lng) / 2.0)), 2)
                )
              )
            )
          )::numeric, 1)::double precision
        else null
      end as distance_miles,
      a.mode as anchor_mode,
      a.city as anchor_city,
      a.state as anchor_state,
      a.radius_miles as anchor_radius
    from public.resources r
    cross join req
    cross join anchor a
    where r.status = 'verified'
      and (r.is_event = false or r.event_ends_at is null or r.event_ends_at > now())
      and (p_ids is null or cardinality(p_ids) = 0 or r.id = any(p_ids))
      and (p_category is null or p_category = 'all' or r.category = p_category)
      and (not coalesce(p_no_id, false) or r.no_id_required = true)
      and (not coalesce(p_walk_in, false) or r.walk_in = true)
      and (not coalesce(p_free, false) or r.is_free = true)
      and (not coalesce(p_hud, false) or r.hud_need_tier = 'high_priority')
      and (not coalesce(p_events, false) or r.is_event = true)
      and (
        a.mode = 'city_radius'
        or (
          (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
          and (p_counties is null or cardinality(p_counties) = 0 or r.county = any(p_counties))
          and (p_cities is null or cardinality(p_cities) = 0 or r.city = any(p_cities))
        )
      )
      and (
        a.mode = 'city_radius'
        and (
          (r.lat is not null and r.lng is not null
            and r.lat between a.lat - (a.radius_miles / 68.5) and a.lat + (a.radius_miles / 68.5)
            and r.lng between a.lng - (a.radius_miles / greatest(15.0, 69.1 * cos(radians(a.lat)))) and a.lng + (a.radius_miles / greatest(15.0, 69.1 * cos(radians(a.lat)))))
          or (lower(r.city) = lower(a.city) and upper(r.state) = upper(a.state))
        )
        or a.mode <> 'city_radius'
      )
      and (
        req.q is null
        or (
          a.mode = 'query_radius'
          and r.lat is not null
          and r.lng is not null
          and r.lat between a.lat - (a.radius_miles / 68.5) and a.lat + (a.radius_miles / 68.5)
          and r.lng between a.lng - (a.radius_miles / greatest(15.0, 69.1 * cos(radians(a.lat)))) and a.lng + (a.radius_miles / greatest(15.0, 69.1 * cos(radians(a.lat))))
        )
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
  filtered as (
    select s.*
    from scored s
    cross join req
    where
      case
        when s.anchor_mode = 'city_radius' then
          (s.distance_miles is not null and s.distance_miles <= s.anchor_radius)
          or (lower(s.city) = lower(s.anchor_city) and upper(s.state) = upper(s.anchor_state))
        when s.anchor_mode = 'query_radius' then
          (s.distance_miles is not null and s.distance_miles <= s.anchor_radius)
          or s.org_name ilike '%' || req.q || '%'
          or s.city ilike '%' || req.q || '%'
          or s.county ilike '%' || req.q || '%'
          or s.address ilike '%' || req.q || '%'
        else true
      end
  ),
  paged as (
    select *
    from filtered
    order by
      case when anchor_mode in ('city_radius', 'query_radius', 'geo_sort') then coalesce(distance_miles, 99999.0) else 0 end asc,
      is_event desc,
      case when phone is not null then 0 else 1 end asc,
      case hud_need_tier when 'high_priority' then 0 when 'elevated' then 1 else 2 end asc,
      id asc
    limit (select lim from req)
    offset (select off from req)
  )
  select jsonb_build_object(
    'total_count', (select count(*) from filtered),
    'resolved_area', (
      select case
        when a.mode in ('city_radius', 'query_radius') then
          jsonb_build_object(
            'label', a.label,
            'city', a.city,
            'state', a.state,
            'lat', round(a.lat::numeric, 5)::double precision,
            'lng', round(a.lng::numeric, 5)::double precision,
            'radius_miles', a.radius_miles,
            'mode', a.mode
          )
        else null
      end
      from anchor a
    ),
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
          case when r.anchor_mode in ('city_radius', 'query_radius', 'geo_sort') then coalesce(r.distance_miles, 99999.0) else 0 end asc,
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

grant execute on function public.query_directory_resources(
  text, text[], text[], text[], text, text, boolean, boolean, boolean, boolean, boolean, bigint[], int, int, double precision, double precision, double precision
) to anon, authenticated;

-- Upgrade get_directory_map_pins() with the exact same surrounding-area radius logic so Map & List match 1:1
drop function if exists public.get_directory_map_pins(
  text[], text[], text[], text, text, boolean, boolean, boolean, boolean, boolean
);

create or replace function public.get_directory_map_pins(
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
  p_radius_miles double precision default 25
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with req as (
    select
      nullif(trim(coalesce(p_query, '')), '') as q,
      greatest(0.0, least(coalesce(p_radius_miles, 25.0), 150.0)) as rad
  ),
  parsed_q as (
    select
      req.q,
      (req.q is not null and req.q ~ '^[0-9]{5}$') as is_zip,
      case
        when req.q is not null and req.q ~ '^[a-zA-Z][a-zA-Z[:space:]\.\-'']{1,45}(,[[:space:]]*[a-zA-Z]{2})?$'
        then trim(split_part(req.q, ',', 1))
        else null
      end as q_city,
      case
        when req.q is not null and req.q ~ '^[a-zA-Z][a-zA-Z[:space:]\.\-'']{1,45},[[:space:]]*[a-zA-Z]{2}$'
        then upper(trim(split_part(req.q, ',', 2)))
        else null
      end as q_state
    from req
  ),
  city_filter_anchor as (
    select
      'city_radius'::text as mode,
      r.city,
      upper(r.state) as state,
      avg(r.lat)::double precision as lat,
      avg(r.lng)::double precision as lng
    from public.resources r
    cross join req
    where req.rad > 0
      and p_cities is not null
      and cardinality(p_cities) = 1
      and r.status = 'verified'
      and r.lat is not null and r.lng is not null
      and lower(r.city) = lower(p_cities[1])
      and (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
      and (p_counties is null or cardinality(p_counties) = 0 or r.county = any(p_counties))
    group by r.city, upper(r.state)
    order by count(*) desc
    limit 1
  ),
  zip_query_anchor as (
    select
      'query_radius'::text as mode,
      r.city,
      upper(r.state) as state,
      avg(r.lat)::double precision as lat,
      avg(r.lng)::double precision as lng
    from public.resources r
    cross join req
    cross join parsed_q pq
    where req.rad > 0
      and (p_cities is null or cardinality(p_cities) = 0)
      and pq.is_zip
      and r.status = 'verified'
      and r.lat is not null and r.lng is not null
      and (
        r.address ilike '%' || pq.q || '%'
        or exists (
          select 1 from public.municipalities m
          where m.zip_prefixes @> array[pq.q]::text[]
            and lower(m.name) = lower(r.city)
            and upper(m.state) = upper(r.state)
        )
      )
    group by r.city, upper(r.state)
    order by count(*) desc
    limit 1
  ),
  city_query_anchor as (
    select
      'query_radius'::text as mode,
      r.city,
      upper(r.state) as state,
      avg(r.lat)::double precision as lat,
      avg(r.lng)::double precision as lng
    from public.resources r
    cross join req
    cross join parsed_q pq
    where req.rad > 0
      and (p_cities is null or cardinality(p_cities) = 0)
      and not pq.is_zip
      and pq.q_city is not null
      and r.status = 'verified'
      and r.lat is not null and r.lng is not null
      and lower(r.city) = lower(pq.q_city)
      and (pq.q_state is null or upper(r.state) = pq.q_state)
      and (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
    group by r.city, upper(r.state)
    order by count(*) desc
    limit 1
  ),
  anchor as (
    select
      coalesce(cfa.mode, zqa.mode, cqa.mode, 'none') as mode,
      coalesce(cfa.city, zqa.city, cqa.city) as city,
      coalesce(cfa.state, zqa.state, cqa.state) as state,
      coalesce(cfa.lat, zqa.lat, cqa.lat) as lat,
      coalesce(cfa.lng, zqa.lng, cqa.lng) as lng,
      req.rad as radius_miles
    from req
    left join city_filter_anchor cfa on true
    left join zip_query_anchor zqa on cfa.mode is null
    left join city_query_anchor cqa on cfa.mode is null and zqa.mode is null
  ),
  scored as (
    select
      r.*,
      case
        when a.lat is not null and a.lng is not null then
          3958.8 * 2 * asin(
            sqrt(
              least(
                1.0,
                power(sin(radians((r.lat - a.lat) / 2.0)), 2) +
                cos(radians(a.lat)) * cos(radians(r.lat)) *
                power(sin(radians((r.lng - a.lng) / 2.0)), 2)
              )
            )
          )
        else null
      end as dist_mi,
      a.mode as anchor_mode,
      a.city as anchor_city,
      a.state as anchor_state,
      a.radius_miles as anchor_radius
    from public.resources r
    cross join req
    cross join anchor a
    where r.status = 'verified'
      and r.is_confidential_location = false
      and r.lat is not null and r.lng is not null
      and (r.is_event = false or r.event_ends_at is null or r.event_ends_at > now())
      and (p_category is null or p_category = 'all' or r.category = p_category)
      and (not coalesce(p_no_id, false) or r.no_id_required = true)
      and (not coalesce(p_walk_in, false) or r.walk_in = true)
      and (not coalesce(p_free, false) or r.is_free = true)
      and (not coalesce(p_hud, false) or r.hud_need_tier = 'high_priority')
      and (not coalesce(p_events, false) or r.is_event = true)
      and (
        a.mode = 'city_radius'
        or (
          (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
          and (p_counties is null or cardinality(p_counties) = 0 or r.county = any(p_counties))
          and (p_cities is null or cardinality(p_cities) = 0 or r.city = any(p_cities))
        )
      )
      and (
        a.mode <> 'city_radius'
        or (
          r.lat between a.lat - (a.radius_miles / 68.5) and a.lat + (a.radius_miles / 68.5)
          and r.lng between a.lng - (a.radius_miles / greatest(15.0, 69.1 * cos(radians(a.lat)))) and a.lng + (a.radius_miles / greatest(15.0, 69.1 * cos(radians(a.lat))))
        )
        or (lower(r.city) = lower(a.city) and upper(r.state) = upper(a.state))
      )
      and (
        req.q is null
        or (
          a.mode = 'query_radius'
          and r.lat between a.lat - (a.radius_miles / 68.5) and a.lat + (a.radius_miles / 68.5)
          and r.lng between a.lng - (a.radius_miles / greatest(15.0, 69.1 * cos(radians(a.lat)))) and a.lng + (a.radius_miles / greatest(15.0, 69.1 * cos(radians(a.lat))))
        )
        or r.org_name ilike '%' || req.q || '%'
        or r.city ilike '%' || req.q || '%'
        or r.county ilike '%' || req.q || '%'
        or r.state ilike req.q
        or r.address ilike '%' || req.q || '%'
      )
  )
  select coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'lat', r.lat,
        'lng', r.lng,
        'cat', r.category,
        'city', r.city,
        'state', r.state,
        'county', r.county,
        'name', r.org_name,
        'hud', r.hud_need_tier = 'high_priority',
        'phone', r.phone,
        'addr', r.address
      )
    )
    from scored r
    cross join req
    where
      case
        when r.anchor_mode = 'city_radius' then
          (r.dist_mi is not null and r.dist_mi <= r.anchor_radius)
          or (lower(r.city) = lower(r.anchor_city) and upper(r.state) = upper(r.anchor_state))
        when r.anchor_mode = 'query_radius' then
          (r.dist_mi is not null and r.dist_mi <= r.anchor_radius)
          or r.org_name ilike '%' || req.q || '%'
          or r.city ilike '%' || req.q || '%'
          or r.county ilike '%' || req.q || '%'
          or r.address ilike '%' || req.q || '%'
        else true
      end
  ), '[]'::jsonb);
$$;

grant execute on function public.get_directory_map_pins(
  text[], text[], text[], text, text, boolean, boolean, boolean, boolean, boolean, double precision
) to anon, authenticated;
