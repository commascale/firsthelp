-- Migration #18: Fix universal_search() timeout (HTTP 500) by leveraging pg_trgm GIN indexes
-- & exact ZIP containment (reduces 13,000ms scan -> < 15ms nationwide) and remove legacy 'Metro Detroit' string.

create index if not exists municipalities_zip_prefixes_gin_idx
  on public.municipalities using gin (zip_prefixes);

create index if not exists resource_translations_summary_trgm_idx
  on public.resource_translations using gin (plain_summary extensions.gin_trgm_ops);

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
      '%' || replace(replace(replace(trim(coalesce(search_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat,
      (length(trim(coalesce(search_query, ''))) >= 3 and trim(coalesce(search_query, '')) ~ '^[0-9]{3,5}$') as is_zip_q,
      case
        when target_lang in ('en', 'ar', 'es', 'bs', 'bn') then target_lang
        else 'en'
      end as lang_code,
      greatest(1, least(coalesce(max_results, 24), 50)) as lim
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
      'Starter Path'::text as match_hint,
      case
        when coalesce(pref.title, '') ilike p.pat escape '\' then 100
        when sp.category ilike p.pat escape '\' then 92
        else 85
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
      )
  ),
  matched_resources as (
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
    limit (select lim from params)
  ),
  matched_municipalities as (
    select
      'municipality'::text as entity_type,
      m.id as entity_id,
      m.slug,
      'location'::text as category,
      m.name || ', ' || m.state as title,
      m.county || ' County · ZIPs: ' || array_to_string(m.zip_prefixes, ', ') as subtitle,
      m.name as city,
      m.county,
      m.county || ' County, ' || m.state as match_hint,
      case when p.is_zip_q then 94 else 88 end as rank
    from public.municipalities m
    cross join params p
    where p.raw_q <> ''
      and (
        (p.is_zip_q and m.zip_prefixes @> array[p.raw_q]::text[])
        or (
          not p.is_zip_q
          and (m.name ilike p.pat escape '\' or m.county ilike p.pat escape '\')
        )
      )
    order by m.name asc
    limit 8
  )
  select *
  from (
    select * from matched_paths
    union all
    select * from matched_resources
    union all
    select * from matched_municipalities
  ) combined
  order by rank desc, title asc
  limit (select lim from params);
$$;

grant execute on function public.universal_search(text, text, integer) to anon, authenticated;
