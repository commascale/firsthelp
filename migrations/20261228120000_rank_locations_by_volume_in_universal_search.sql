-- Migration #23: Rank matching cities/locations by verified local service volume
-- so major hubs (e.g. Detroit, MI; Jackson, MS) always outrank 1-listing towns with the same name or prefix.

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
      (
        case
          when p.is_zip_q then 260
          when p.q_city is not null and lower(c.city) = p.q_city then 240
          when p.q_city is not null and lower(c.city) like p.q_city || '%' then 210
          when p.q_city is not null and length(p.q_city) >= 4
            and extensions.levenshtein_less_equal(lower(c.city), p.q_city, 2) = 1 then 180
          when p.q_city is not null and length(p.q_city) >= 5
            and extensions.levenshtein_less_equal(lower(c.city), p.q_city, 2) = 2 then 150
          when lower(c.county) like p.low_q || '%' then 120
          else 105
        end
        + least(c.res_count, 25)
      )::int as rank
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
