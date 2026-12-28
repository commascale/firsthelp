-- Migration #22: True Fuzzy Typo-Tolerant Search (pg_trgm + fuzzystrmatch + unaccent)
-- & Location-First Type-Ahead Suggestions across all 3,587 services and 3,338 U.S. municipalities ($0/mo).

create extension if not exists fuzzystrmatch with schema extensions;
create extension if not exists unaccent with schema extensions;

-- Fast pure-SQL typo-tolerant category mapper (e.g., "sheltr" -> housing, "pantrie" -> food, "imigration" -> newcomer)
create or replace function public.resolve_fuzzy_category(p_raw text)
returns text
language sql
immutable
security invoker
set search_path = ''
as $$
  with clean as (
    select lower(trim(regexp_replace(coalesce(p_raw, ''), '[^a-zA-Z0-9\s]', ' ', 'g'))) as q
  ),
  tokens as (
    select tok
    from clean, lateral unnest(regexp_split_to_array(clean.q, '\s+')) as tok
    where length(tok) >= 3
  ),
  vocab(term, cat) as (
    values
      ('food', 'food'),
      ('pantry', 'food'),
      ('pantries', 'food'),
      ('groceries', 'food'),
      ('grocery', 'food'),
      ('meals', 'food'),
      ('hungry', 'food'),
      ('halal', 'food'),
      ('produce', 'food'),
      ('shelter', 'housing'),
      ('housing', 'housing'),
      ('homeless', 'housing'),
      ('eviction', 'housing'),
      ('warming', 'housing'),
      ('rent', 'housing'),
      ('utility', 'housing'),
      ('utilities', 'housing'),
      ('clinic', 'health'),
      ('health', 'health'),
      ('doctor', 'health'),
      ('dental', 'health'),
      ('medical', 'health'),
      ('vaccine', 'health'),
      ('mental', 'health'),
      ('therapy', 'health'),
      ('addiction', 'addiction'),
      ('recovery', 'addiction'),
      ('rehab', 'addiction'),
      ('narcan', 'addiction'),
      ('detox', 'addiction'),
      ('sober', 'addiction'),
      ('opioid', 'addiction'),
      ('substance', 'addiction'),
      ('legal', 'legal'),
      ('lawyer', 'legal'),
      ('attorney', 'legal'),
      ('court', 'legal'),
      ('asylum', 'legal'),
      ('immigration', 'newcomer'),
      ('immigrant', 'newcomer'),
      ('newcomer', 'newcomer'),
      ('refugee', 'newcomer'),
      ('citizenship', 'newcomer'),
      ('welcome', 'newcomer'),
      ('esl', 'newcomer'),
      ('english', 'newcomer')
  )
  select v.cat
  from tokens t
  join vocab v
    on t.tok = v.term
    or (length(t.tok) >= 4 and length(v.term) >= 4 and extensions.levenshtein_less_equal(t.tok, v.term, 2) <= case when length(v.term) >= 6 then 2 else 1 end)
  order by
    extensions.levenshtein_less_equal(t.tok, v.term, 2) asc,
    abs(length(t.tok) - length(v.term)) asc
  limit 1;
$$;

grant execute on function public.resolve_fuzzy_category(text) to anon, authenticated;

-- 1. Upgrade universal_search() with Location-First Type-Ahead + Fuzzy Typo Tolerance (Levenshtein + pg_trgm)
create or replace function public.universal_search(
  search_query text,
  target_lang text default 'en'::text,
  max_results integer default 24
)
returns table(
  entity_type text,
  entity_id bigint,
  slug text,
  category text,
  title text,
  subtitle text,
  city text,
  county text,
  match_hint text,
  rank integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      trim(coalesce(search_query, '')) as raw_q,
      lower(trim(coalesce(search_query, ''))) as low_q,
      '%' || replace(replace(replace(trim(coalesce(search_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat,
      (length(trim(coalesce(search_query, ''))) >= 3 and trim(coalesce(search_query, '')) ~ '^[0-9]{3,5}$') as is_zip_q,
      public.resolve_fuzzy_category(trim(coalesce(search_query, ''))) as fuzzy_cat,
      case
        when trim(coalesce(search_query, '')) ~ '^[a-zA-Z][a-zA-Z[:space:]\.\-'']{1,45}(,[[:space:]]*[a-zA-Z]{2})?$'
        then lower(trim(split_part(trim(coalesce(search_query, '')), ',', 1)))
        else null
      end as q_city,
      case
        when trim(coalesce(search_query, '')) ~ '^[a-zA-Z][a-zA-Z[:space:]\.\-'']{1,45},[[:space:]]*[a-zA-Z]{2}$'
        then upper(trim(split_part(trim(coalesce(search_query, '')), ',', 2)))
        else null
      end as q_state,
      case
        when target_lang in ('en', 'ar', 'es', 'bs', 'bn') then target_lang
        else 'en'
      end as lang_code,
      greatest(1, least(coalesce(max_results, 24), 50)) as lim
  ),
  -- Distinct verified U.S. cities with resource counts (covers all 3,338 cities nationwide)
  city_catalog as (
    select
      min(r.id) as sample_id,
      r.city,
      r.county,
      upper(r.state) as state,
      count(*)::int as res_count
    from public.resources r
    where r.status = 'verified'
      and (r.is_event = false or r.event_ends_at is null or r.event_ends_at > now())
    group by r.city, r.county, upper(r.state)
  ),
  matched_locations as (
    select
      'municipality'::text as entity_type,
      c.sample_id as entity_id,
      lower(regexp_replace(c.city || '-' || c.state, '[^a-zA-Z0-9]+', '-', 'g')) as slug,
      'location'::text as category,
      c.city || ', ' || c.state as title,
      c.county || ' County · ' || c.res_count || ' local ' || case when c.res_count = 1 then 'listing' else 'listings' end || ' (+25 mi surrounding)' as subtitle,
      c.city,
      c.county,
      case
        when p.is_zip_q then 'ZIP ' || p.raw_q || ' · +25 mi'
        when p.q_city is not null and lower(c.city) <> p.q_city and not (lower(c.city) like p.q_city || '%')
          then 'Did you mean? · +25 mi'
        else c.county || ' County, ' || c.state || ' · +25 mi'
      end as match_hint,
      case
        when p.is_zip_q then 112
        when p.q_city is not null and lower(c.city) = p.q_city then 110
        when p.q_city is not null and lower(c.city) like p.q_city || '%' then 106
        when p.q_city is not null and length(p.q_city) >= 4
          and extensions.levenshtein_less_equal(lower(c.city), p.q_city, 2) = 1 then 103
        when p.q_city is not null and length(p.q_city) >= 5
          and extensions.levenshtein_less_equal(lower(c.city), p.q_city, 2) = 2 then 101
        when lower(c.county) like p.low_q || '%' then 98
        else 94
      end as rank,
      c.res_count
    from city_catalog c
    cross join params p
    where p.raw_q <> ''
      and (p.q_state is null or c.state = p.q_state)
      and (
        (
          p.is_zip_q
          and exists (
            select 1 from public.municipalities m
            where m.zip_prefixes @> array[p.raw_q]::text[]
              and lower(m.name) = lower(c.city)
              and upper(m.state) = c.state
          )
        )
        or (
          not p.is_zip_q
          and p.fuzzy_cat is null
          and (
            (p.q_city is not null and lower(c.city) like p.q_city || '%')
            or lower(c.county) like p.low_q || '%'
            or (
              p.q_city is not null
              and length(p.q_city) >= 4
              and abs(length(c.city) - length(p.q_city)) <= 2
              and extensions.levenshtein_less_equal(lower(c.city), p.q_city, 2) <= case when length(p.q_city) >= 5 then 2 else 1 end
            )
          )
        )
      )
    order by rank desc, c.res_count desc, c.city asc
    limit 6
  ),
  matched_paths as (
    select
      'starter_path'::text as entity_type,
      sp.id as entity_id,
      sp.slug,
      sp.category,
      coalesce(pref.title, en.title, sp.slug) as title,
      coalesce(pref.subtitle, en.subtitle, '') as subtitle,
      'Nationwide'::text as city,
      'All 50 States'::text as county,
      'Starter Guide'::text as match_hint,
      case
        when coalesce(pref.title, '') ilike p.pat escape '\' then 99
        when p.fuzzy_cat is not null and sp.category = p.fuzzy_cat then 97
        when sp.category ilike p.pat escape '\' then 95
        else 88
      end as rank
    from public.starter_paths sp
    cross join params p
    left join public.starter_path_translations pref
      on pref.starter_path_id = sp.id and pref.lang = p.lang_code
    left join public.starter_path_translations en
      on en.starter_path_id = sp.id and en.lang = 'en'
    where p.raw_q <> ''
      and not p.is_zip_q
      and (
        sp.category ilike p.pat escape '\'
        or sp.slug ilike p.pat escape '\'
        or coalesce(pref.title, '') ilike p.pat escape '\'
        or coalesce(pref.subtitle, '') ilike p.pat escape '\'
        or coalesce(en.title, '') ilike p.pat escape '\'
        or (p.fuzzy_cat is not null and sp.category = p.fuzzy_cat)
      )
  ),
  exact_resources as (
    select
      'resource'::text as entity_type,
      r.id as entity_id,
      r.slug,
      r.category,
      coalesce(pref.title, en.title, r.org_name) as title,
      coalesce(pref.plain_summary, en.plain_summary, r.hours_summary) as subtitle,
      r.city,
      r.county,
      case
        when p.is_zip_q then 'ZIP ' || p.raw_q || ' · ' || r.city || ', ' || r.state
        when r.no_id_required and (p.raw_q ilike '%no id%' or p.raw_q ilike '%بدون هوية%' or p.raw_q ilike '%sin id%' or p.raw_q ilike '%bez lične%' or p.raw_q ilike '%আইডি লাগে না%') then 'No ID Needed'
        when r.walk_in and (p.raw_q ilike '%walk%' or p.raw_q ilike '%حضور مباشر%' or p.raw_q ilike '%sin cita%' or p.raw_q ilike '%bez najave%' or p.raw_q ilike '%সরাসরি%') then 'Walk-In Welcome'
        else r.city || ', ' || r.state || ' · ' || r.county || ' County'
      end as match_hint,
      case
        when p.is_zip_q and r.address ilike '%' || p.raw_q || '%' then 99
        when r.org_name ilike p.pat escape '\' then 96
        when r.city ilike p.pat escape '\' then 92
        when r.county ilike p.pat escape '\' then 89
        when r.category ilike p.pat escape '\' then 86
        else 82
      end as rank
    from public.resources r
    cross join params p
    left join public.resource_translations pref
      on pref.resource_id = r.id and pref.lang = p.lang_code
    left join public.resource_translations en
      on en.resource_id = r.id and en.lang = 'en'
    where p.raw_q <> ''
      and r.status = 'verified'
      and (r.is_event = false or r.event_ends_at is null or r.event_ends_at > now())
      and (
        (p.is_zip_q and r.address ilike '%' || p.raw_q || '%')
        or (
          not p.is_zip_q
          and (
            r.org_name ilike p.pat escape '\'
            or r.city ilike p.pat escape '\'
            or r.county ilike p.pat escape '\'
            or r.state ilike p.raw_q
            or r.category ilike p.pat escape '\'
            or coalesce(pref.title, '') ilike p.pat escape '\'
            or coalesce(pref.plain_summary, '') ilike p.pat escape '\'
            or (r.no_id_required and (p.raw_q ilike '%no id%' or p.raw_q ilike '%بدون هوية%' or p.raw_q ilike '%sin id%' or p.raw_q ilike '%bez lične%' or p.raw_q ilike '%আইডি লাগে না%'))
            or (r.walk_in and (p.raw_q ilike '%walk%' or p.raw_q ilike '%حضور مباشر%' or p.raw_q ilike '%sin cita%' or p.raw_q ilike '%bez najave%' or p.raw_q ilike '%সরাসরি%'))
          )
        )
      )
    order by rank desc, case when r.phone is not null then 0 else 1 end asc, r.id asc
    limit 12
  ),
  fuzzy_resources as (
    select
      'resource'::text as entity_type,
      r.id as entity_id,
      r.slug,
      r.category,
      coalesce(pref.title, en.title, r.org_name) as title,
      coalesce(pref.plain_summary, en.plain_summary, r.hours_summary) as subtitle,
      r.city,
      r.county,
      case
        when p.fuzzy_cat is not null and r.category = p.fuzzy_cat
          then 'Closest match · ' || r.city || ', ' || r.state
        else 'Similar match · ' || r.city || ', ' || r.state
      end as match_hint,
      case
        when p.fuzzy_cat is not null and r.category = p.fuzzy_cat then 84
        when extensions.word_similarity(p.low_q, lower(r.org_name)) >= 0.45 then 83
        else 78
      end as rank
    from public.resources r
    cross join params p
    left join public.resource_translations pref
      on pref.resource_id = r.id and pref.lang = p.lang_code
    left join public.resource_translations en
      on en.resource_id = r.id and en.lang = 'en'
    where p.raw_q <> ''
      and not p.is_zip_q
      and length(p.raw_q) >= 4
      and (select count(*) from exact_resources) < 6
      and r.status = 'verified'
      and (r.is_event = false or r.event_ends_at is null or r.event_ends_at > now())
      and r.id not in (select er.entity_id from exact_resources er)
      and (
        (p.fuzzy_cat is not null and r.category = p.fuzzy_cat)
        or extensions.word_similarity(p.low_q, lower(r.org_name)) >= 0.40
        or (
          p.q_city is not null
          and abs(length(r.city) - length(p.q_city)) <= 2
          and extensions.levenshtein_less_equal(lower(r.city), p.q_city, 2) <= case when length(p.q_city) >= 5 then 2 else 1 end
        )
      )
    order by
      rank desc,
      case when r.phone is not null then 0 else 1 end asc,
      case r.hud_need_tier when 'high_priority' then 0 when 'elevated' then 1 else 2 end asc,
      r.id asc
    limit 10
  )
  select
    combined.entity_type,
    combined.entity_id,
    combined.slug,
    combined.category,
    combined.title,
    combined.subtitle,
    combined.city,
    combined.county,
    combined.match_hint,
    combined.rank
  from (
    select entity_type, entity_id, slug, category, title, subtitle, city, county, match_hint, rank from matched_locations
    union all
    select entity_type, entity_id, slug, category, title, subtitle, city, county, match_hint, rank from matched_paths
    union all
    select entity_type, entity_id, slug, category, title, subtitle, city, county, match_hint, rank from exact_resources
    union all
    select entity_type, entity_id, slug, category, title, subtitle, city, county, match_hint, rank from fuzzy_resources
  ) combined
  order by combined.rank desc, combined.title asc
  limit (select lim from params);
$$;

grant execute on function public.universal_search(text, text, integer) to anon, authenticated;

-- 2. Upgrade query_directory_resources() with fuzzy city auto-correction ("Detriot" -> Detroit, MI + 25 mi)
--    and typo-tolerant keyword/org fallback ("sheltr", "pantrie", "gleners")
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
      lower(nullif(trim(coalesce(p_query, '')), '')) as low_q,
      public.resolve_fuzzy_category(trim(coalesce(p_query, ''))) as fuzzy_cat,
      greatest(1, least(coalesce(p_limit, 48), 200)) as lim,
      greatest(0, coalesce(p_offset, 0)) as off,
      greatest(0.0, least(coalesce(p_radius_miles, 25.0), 150.0)) as rad,
      (p_lat is not null and p_lng is not null) as has_explicit_geo
  ),
  parsed_q as (
    select
      req.q,
      req.low_q,
      req.fuzzy_cat,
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
      null::text as corrected_from,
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
      ('ZIP ' || pq.q || ' · ' || r.city || ', ' || upper(r.state)) as label,
      null::text as corrected_from,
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
      null::text as corrected_from,
      avg(r.lat)::double precision as lat,
      avg(r.lng)::double precision as lng
    from public.resources r
    cross join req
    cross join parsed_q pq
    where req.rad > 0
      and (p_cities is null or cardinality(p_cities) = 0)
      and not pq.is_zip
      and pq.q_city is not null
      and pq.fuzzy_cat is null
      and r.status = 'verified'
      and r.lat is not null and r.lng is not null
      and lower(r.city) = lower(pq.q_city)
      and (pq.q_state is null or upper(r.state) = pq.q_state)
      and (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
    group by r.city, upper(r.state)
    order by count(*) desc
    limit 1
  ),
  fuzzy_city_query_anchor as (
    select
      'query_radius'::text as mode,
      r.city,
      upper(r.state) as state,
      (r.city || ', ' || upper(r.state)) as label,
      pq.q as corrected_from,
      avg(r.lat)::double precision as lat,
      avg(r.lng)::double precision as lng
    from public.resources r
    cross join req
    cross join parsed_q pq
    where req.rad > 0
      and (p_cities is null or cardinality(p_cities) = 0)
      and not pq.is_zip
      and pq.q_city is not null
      and pq.fuzzy_cat is null
      and length(pq.q_city) >= 4
      and not exists (select 1 from city_query_anchor)
      and r.status = 'verified'
      and r.lat is not null and r.lng is not null
      and (pq.q_state is null or upper(r.state) = pq.q_state)
      and (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
      and abs(length(r.city) - length(pq.q_city)) <= 2
      and extensions.levenshtein_less_equal(lower(r.city), lower(pq.q_city), 2) <= case when length(pq.q_city) >= 5 then 2 else 1 end
    group by r.city, upper(r.state), pq.q, pq.q_city
    order by
      extensions.levenshtein_less_equal(lower(r.city), lower(pq.q_city), 2) asc,
      count(*) desc,
      extensions.similarity(lower(r.city), lower(pq.q_city)) desc
    limit 1
  ),
  anchor as (
    select
      coalesce(cfa.mode, zqa.mode, cqa.mode, fqa.mode, case when req.has_explicit_geo then 'geo_sort' else 'none' end) as mode,
      coalesce(cfa.city, zqa.city, cqa.city, fqa.city) as city,
      coalesce(cfa.state, zqa.state, cqa.state, fqa.state) as state,
      coalesce(cfa.label, zqa.label, cqa.label, fqa.label) as label,
      coalesce(cfa.corrected_from, zqa.corrected_from, cqa.corrected_from, fqa.corrected_from) as corrected_from,
      coalesce(cfa.lat, zqa.lat, cqa.lat, fqa.lat, p_lat) as lat,
      coalesce(cfa.lng, zqa.lng, cqa.lng, fqa.lng, p_lng) as lng,
      req.rad as radius_miles
    from req
    left join city_filter_anchor cfa on true
    left join zip_query_anchor zqa on cfa.mode is null
    left join city_query_anchor cqa on cfa.mode is null and zqa.mode is null
    left join fuzzy_city_query_anchor fqa on cfa.mode is null and zqa.mode is null and cqa.mode is null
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
        or (req.fuzzy_cat is not null and r.category = req.fuzzy_cat)
        or (length(req.q) >= 4 and a.mode <> 'query_radius' and extensions.word_similarity(req.low_q, lower(r.org_name)) >= 0.42)
        or exists (
          select 1 from public.resource_translations rt
          where rt.resource_id = r.id
            and rt.lang = req.lang
            and (
              rt.title ilike '%' || req.q || '%'
              or rt.plain_summary ilike '%' || req.q || '%'
            )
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
            'mode', a.mode,
            'corrected_from', a.corrected_from
          )
        else null
      end
      from anchor a
    ),
    'fuzzy_category', (select req.fuzzy_cat from req),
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

-- 3. Mirror fuzzy city & keyword matching inside get_directory_map_pins() so Map & List always match 1:1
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
      lower(nullif(trim(coalesce(p_query, '')), '')) as low_q,
      public.resolve_fuzzy_category(trim(coalesce(p_query, ''))) as fuzzy_cat,
      greatest(0.0, least(coalesce(p_radius_miles, 25.0), 150.0)) as rad
  ),
  parsed_q as (
    select
      req.q,
      req.fuzzy_cat,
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
      and pq.fuzzy_cat is null
      and r.status = 'verified'
      and r.lat is not null and r.lng is not null
      and lower(r.city) = lower(pq.q_city)
      and (pq.q_state is null or upper(r.state) = pq.q_state)
      and (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
    group by r.city, upper(r.state)
    order by count(*) desc
    limit 1
  ),
  fuzzy_city_query_anchor as (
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
      and pq.fuzzy_cat is null
      and length(pq.q_city) >= 4
      and not exists (select 1 from city_query_anchor)
      and r.status = 'verified'
      and r.lat is not null and r.lng is not null
      and (pq.q_state is null or upper(r.state) = pq.q_state)
      and (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
      and abs(length(r.city) - length(pq.q_city)) <= 2
      and extensions.levenshtein_less_equal(lower(r.city), lower(pq.q_city), 2) <= case when length(pq.q_city) >= 5 then 2 else 1 end
    group by r.city, upper(r.state), pq.q_city
    order by
      extensions.levenshtein_less_equal(lower(r.city), lower(pq.q_city), 2) asc,
      count(*) desc
    limit 1
  ),
  anchor as (
    select
      coalesce(cfa.mode, zqa.mode, cqa.mode, fqa.mode, 'none') as mode,
      coalesce(cfa.city, zqa.city, cqa.city, fqa.city) as city,
      coalesce(cfa.state, zqa.state, cqa.state, fqa.state) as state,
      coalesce(cfa.lat, zqa.lat, cqa.lat, fqa.lat) as lat,
      coalesce(cfa.lng, zqa.lng, cqa.lng, fqa.lng) as lng,
      req.rad as radius_miles
    from req
    left join city_filter_anchor cfa on true
    left join zip_query_anchor zqa on cfa.mode is null
    left join city_query_anchor cqa on cfa.mode is null and zqa.mode is null
    left join fuzzy_city_query_anchor fqa on cfa.mode is null and zqa.mode is null and cqa.mode is null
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
        or (req.fuzzy_cat is not null and r.category = req.fuzzy_cat)
        or (length(req.q) >= 4 and a.mode <> 'query_radius' and extensions.word_similarity(req.low_q, lower(r.org_name)) >= 0.42)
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
