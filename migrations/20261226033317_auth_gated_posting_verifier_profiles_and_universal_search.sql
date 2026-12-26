-- 1. Authorized posting & Verifier Profiles (strict RLS, zero permissive authenticated policies)

create table public.verifier_profiles (
  user_id text primary key references auth."user"(id) on delete cascade,
  display_name text not null,
  organization text not null default '',
  role text not null default 'contributor' check (role in ('contributor', 'verifier', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.verifier_profiles enable row level security;

create policy "verifier_profiles_select_own" on public.verifier_profiles
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "verifier_profiles_insert_own" on public.verifier_profiles
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and role in ('contributor', 'verifier')
  );

create policy "verifier_profiles_update_own" on public.verifier_profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and role in ('contributor', 'verifier')
  );

grant select, insert, update on public.verifier_profiles to authenticated;

-- Private schema helper so RLS policies check verifier role cleanly without recursion
create schema if not exists private;

create or replace function private.is_verifier()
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
      and vp.role in ('verifier', 'admin')
  );
$$;

grant usage on schema private to authenticated;
grant execute on function private.is_verifier() to authenticated;

-- 2. Expand ingestion_submissions with structured posting fields & require authorized login to post
alter table public.ingestion_submissions
  add column if not exists address text,
  add column if not exists phone text,
  add column if not exists hours_summary text,
  add column if not exists is_free boolean not null default true,
  add column if not exists no_id_required boolean not null default false,
  add column if not exists walk_in boolean not null default false,
  add column if not exists languages_spoken text[] not null default array['en'],
  add column if not exists published_resource_id bigint references public.resources(id) on delete set null;

create index if not exists ingestion_submissions_submitted_by_idx
  on public.ingestion_submissions (submitted_by, created_at desc);

-- Revoke anonymous posting: posting requires an authenticated account
revoke insert on public.ingestion_submissions from anon;
drop policy if exists "ingestion_anon_insert_pending" on public.ingestion_submissions;
drop policy if exists "ingestion_auth_insert_pending" on public.ingestion_submissions;
drop policy if exists "ingestion_auth_select" on public.ingestion_submissions;
drop policy if exists "ingestion_auth_update" on public.ingestion_submissions;

create policy "ingestion_auth_insert_own" on public.ingestion_submissions
  for insert to authenticated
  with check (
    moderation_status = 'pending'
    and submitted_by = (select auth.uid())
  );

create policy "ingestion_auth_select_own_or_verifier" on public.ingestion_submissions
  for select to authenticated
  using (
    submitted_by = (select auth.uid())
    or private.is_verifier()
  );

create policy "ingestion_verifier_update" on public.ingestion_submissions
  for update to authenticated
  using (private.is_verifier())
  with check (
    private.is_verifier()
    and moderation_status in ('pending', 'approved', 'rejected')
  );

-- 3. Tighten resources, resource_translations, and verification_logs policies to verifier role
drop policy if exists "resources_auth_select_all" on public.resources;
drop policy if exists "resources_auth_insert" on public.resources;
drop policy if exists "resources_auth_update" on public.resources;

create policy "resources_auth_select_verified_or_verifier" on public.resources
  for select to authenticated
  using (
    status = 'verified'
    or created_by = (select auth.uid())
    or private.is_verifier()
  );

create policy "resources_verifier_insert" on public.resources
  for insert to authenticated
  with check (
    private.is_verifier()
    and status in ('pending', 'verified', 'expired', 'flagged')
    and (created_by is null or created_by = (select auth.uid()))
  );

create policy "resources_verifier_update" on public.resources
  for update to authenticated
  using (private.is_verifier())
  with check (
    private.is_verifier()
    and status in ('pending', 'verified', 'expired', 'flagged')
  );

drop policy if exists "resource_translations_auth_select" on public.resource_translations;
drop policy if exists "resource_translations_auth_insert" on public.resource_translations;
drop policy if exists "resource_translations_auth_update" on public.resource_translations;

create policy "resource_translations_auth_select_verified_or_verifier" on public.resource_translations
  for select to authenticated
  using (
    private.is_verifier()
    or exists (
      select 1 from public.resources r
      where r.id = resource_id and r.status = 'verified'
    )
  );

create policy "resource_translations_verifier_insert" on public.resource_translations
  for insert to authenticated
  with check (private.is_verifier());

create policy "resource_translations_verifier_update" on public.resource_translations
  for update to authenticated
  using (private.is_verifier())
  with check (private.is_verifier());

drop policy if exists "verification_logs_auth_select" on public.verification_logs;
drop policy if exists "verification_logs_auth_insert" on public.verification_logs;

create policy "verification_logs_auth_select_own_or_verifier" on public.verification_logs
  for select to authenticated
  using (
    verifier_user_id = (select auth.uid())
    or private.is_verifier()
  );

create policy "verification_logs_auth_insert_scoped" on public.verification_logs
  for insert to authenticated
  with check (
    verifier_user_id = (select auth.uid())
    and (
      action = 'flagged_outdated'
      or private.is_verifier()
    )
  );

-- 4. Universal Cross-Language & ZIP-Code Search RPC (SECURITY INVOKER -> respects RLS automatically)
create or replace function public.universal_search(
  search_query text,
  target_lang text default 'en',
  max_results integer default 24
)
returns table (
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
      '%' || lower(trim(coalesce(search_query, ''))) || '%' as pat,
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
      'Metro Detroit'::text as city,
      'Regional'::text as county,
      'Starter Path'::text as match_hint,
      case
        when lower(coalesce(pref.title, '')) like p.pat then 100
        when lower(sp.category) like p.pat then 92
        else 85
      end as rank
    from public.starter_paths sp
    cross join params p
    left join public.starter_path_translations pref
      on pref.starter_path_id = sp.id and pref.lang = p.lang_code
    left join public.starter_path_translations en
      on en.starter_path_id = sp.id and en.lang = 'en'
    where p.raw_q <> ''
      and (
        lower(sp.category) like p.pat
        or lower(sp.slug) like p.pat
        or exists (
          select 1
          from public.starter_path_translations any_t
          where any_t.starter_path_id = sp.id
            and (
              lower(any_t.title) like p.pat
              or lower(any_t.subtitle) like p.pat
              or lower(any_t.steps_json::text) like p.pat
            )
        )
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
        when r.no_id_required and (lower(p.raw_q) like '%no id%' or lower(p.raw_q) like '%بدون هوية%' or lower(p.raw_q) like '%sin id%') then 'No ID Needed'
        when r.walk_in and lower(p.raw_q) like '%walk%' then 'Walk-In Welcome'
        when exists (
          select 1 from public.municipalities m
          where lower(m.name) = lower(r.city)
            and exists (select 1 from unnest(m.zip_prefixes) z where p.raw_q like z || '%' or z like p.raw_q || '%')
        ) then 'Matched ZIP · ' || r.city
        else r.city || ' · ' || r.county || ' County'
      end as match_hint,
      case
        when lower(coalesce(pref.title, r.org_name)) like p.pat then 98
        when lower(r.org_name) like p.pat then 95
        when lower(r.city) like p.pat or lower(r.county) like p.pat then 90
        when lower(r.category) like p.pat then 86
        else 80
      end as rank
    from public.resources r
    cross join params p
    left join public.resource_translations pref
      on pref.resource_id = r.id and pref.lang = p.lang_code
    left join public.resource_translations en
      on en.resource_id = r.id and en.lang = 'en'
    where p.raw_q <> ''
      and r.status = 'verified'
      and (
        lower(r.org_name) like p.pat
        or lower(r.city) like p.pat
        or lower(r.county) like p.pat
        or lower(r.address) like p.pat
        or lower(r.category) like p.pat
        or lower(r.hours_summary) like p.pat
        or (r.no_id_required and (lower(p.raw_q) like '%no id%' or lower(p.raw_q) like '%بدون هوية%' or lower(p.raw_q) like '%sin id%'))
        or (r.walk_in and (lower(p.raw_q) like '%walk%' or lower(p.raw_q) like '%sin cita%'))
        or exists (
          select 1 from public.municipalities m
          where lower(m.name) = lower(r.city)
            and exists (
              select 1 from unnest(m.zip_prefixes) z
              where p.raw_q like z || '%' or z like p.raw_q || '%'
            )
        )
        or exists (
          select 1
          from public.resource_translations any_t
          where any_t.resource_id = r.id
            and (
              lower(any_t.title) like p.pat
              or lower(any_t.plain_summary) like p.pat
              or lower(any_t.what_to_bring) like p.pat
              or lower(any_t.how_to_start_steps::text) like p.pat
            )
        )
      )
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
      m.county || ' County' as match_hint,
      88 as rank
    from public.municipalities m
    cross join params p
    where p.raw_q <> ''
      and (
        lower(m.name) like p.pat
        or lower(m.county) like p.pat
        or exists (
          select 1 from unnest(m.zip_prefixes) z
          where p.raw_q like z || '%' or z like p.raw_q || '%'
        )
      )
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
