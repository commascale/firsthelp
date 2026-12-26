-- Core schema for Multilingual Community Help Hub (Serverless PostgreSQL 17 + RLS)

create table public.municipalities (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name text not null,
  county text not null,
  state text not null default 'MI',
  zip_prefixes text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index municipalities_county_idx on public.municipalities (county);

create table public.resources (
  id bigint generated always as identity primary key,
  slug text not null unique,
  org_name text not null,
  category text not null check (category in ('newcomer', 'food', 'housing', 'addiction', 'health', 'legal')),
  address text not null,
  city text not null,
  county text not null,
  state text not null default 'MI',
  phone text,
  website_url text,
  source_url text not null,
  source_type text not null default 'nonprofit_site' check (source_type in ('municipal', 'county', 'nonprofit_site', 'social_flyer')),
  hours_summary text not null default 'Call or check official site for current hours',
  is_free boolean not null default true,
  no_id_required boolean not null default false,
  walk_in boolean not null default false,
  languages_spoken text[] not null default array['en'],
  is_event boolean not null default false,
  event_starts_at timestamptz,
  event_ends_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'verified', 'expired', 'flagged')),
  last_verified_at timestamptz not null default now(),
  created_by text default auth.uid(),
  created_at timestamptz not null default now()
);

create index resources_status_category_idx on public.resources (status, category);
create index resources_county_idx on public.resources (county);
create index resources_created_by_idx on public.resources (created_by);

create table public.resource_translations (
  id bigint generated always as identity primary key,
  resource_id bigint not null references public.resources(id) on delete cascade,
  lang text not null check (lang in ('en', 'ar', 'es', 'bs', 'bn')),
  title text not null,
  plain_summary text not null,
  what_to_bring text not null,
  how_to_start_steps jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (resource_id, lang)
);

create index resource_translations_lang_idx on public.resource_translations (lang, resource_id);

create table public.starter_paths (
  id bigint generated always as identity primary key,
  slug text not null unique,
  category text not null check (category in ('newcomer', 'food', 'housing', 'addiction', 'health', 'legal')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.starter_path_translations (
  id bigint generated always as identity primary key,
  starter_path_id bigint not null references public.starter_paths(id) on delete cascade,
  lang text not null check (lang in ('en', 'ar', 'es', 'bs', 'bn')),
  title text not null,
  subtitle text not null,
  steps_json jsonb not null default '[]'::jsonb,
  unique (starter_path_id, lang)
);

create index starter_path_translations_lang_idx on public.starter_path_translations (lang, starter_path_id);

create table public.ingestion_submissions (
  id bigint generated always as identity primary key,
  submitted_by text default auth.uid(),
  input_type text not null default 'manual_entry' check (input_type in ('flyer_image', 'social_post', 'municipal_url', 'manual_entry')),
  org_name text not null,
  category text not null default 'food' check (category in ('newcomer', 'food', 'housing', 'addiction', 'health', 'legal')),
  city text not null,
  county text not null,
  raw_text text not null,
  source_url text,
  parsed_json jsonb not null default '{}'::jsonb,
  moderation_status text not null default 'pending' check (moderation_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create index ingestion_submissions_status_idx on public.ingestion_submissions (moderation_status, created_at desc);

create table public.verification_logs (
  id bigint generated always as identity primary key,
  resource_id bigint not null references public.resources(id) on delete cascade,
  verifier_user_id text default auth.uid(),
  action text not null check (action in ('approved', 'verified_open', 'marked_paused', 'flagged_outdated')),
  note text,
  created_at timestamptz not null default now()
);

create index verification_logs_resource_idx on public.verification_logs (resource_id, created_at desc);
create index verification_logs_verifier_idx on public.verification_logs (verifier_user_id);

-- Row Level Security (strict public read for verified resources; verifier-only moderation)
alter table public.municipalities enable row level security;
alter table public.resources enable row level security;
alter table public.resource_translations enable row level security;
alter table public.starter_paths enable row level security;
alter table public.starter_path_translations enable row level security;
alter table public.ingestion_submissions enable row level security;
alter table public.verification_logs enable row level security;

-- Municipalities: public read
create policy "municipalities_public_select" on public.municipalities
  for select to anon, authenticated using (true);

-- Resources: anon sees only verified; authenticated verifiers see and moderate all
create policy "resources_anon_select_verified" on public.resources
  for select to anon using (status = 'verified');

create policy "resources_auth_select_all" on public.resources
  for select to authenticated using (true);

create policy "resources_auth_insert" on public.resources
  for insert to authenticated
  with check (
    status in ('pending', 'verified', 'expired', 'flagged')
    and (created_by is null or created_by = (select auth.uid()))
  );

create policy "resources_auth_update" on public.resources
  for update to authenticated
  using (true)
  with check (status in ('pending', 'verified', 'expired', 'flagged'));

-- Resource translations: anon sees translations of verified resources only
create policy "resource_translations_anon_select" on public.resource_translations
  for select to anon
  using (
    exists (
      select 1 from public.resources r
      where r.id = resource_id and r.status = 'verified'
    )
  );

create policy "resource_translations_auth_select" on public.resource_translations
  for select to authenticated using (true);

create policy "resource_translations_auth_insert" on public.resource_translations
  for insert to authenticated with check (true);

create policy "resource_translations_auth_update" on public.resource_translations
  for update to authenticated using (true) with check (true);

-- Starter paths: public read
create policy "starter_paths_public_select" on public.starter_paths
  for select to anon, authenticated using (true);

create policy "starter_path_translations_public_select" on public.starter_path_translations
  for select to anon, authenticated using (true);

-- Ingestion submissions: anyone can submit pending flyers/links; only authenticated verifiers read/moderate
create policy "ingestion_anon_insert_pending" on public.ingestion_submissions
  for insert to anon
  with check (moderation_status = 'pending' and submitted_by is null);

create policy "ingestion_auth_insert_pending" on public.ingestion_submissions
  for insert to authenticated
  with check (
    moderation_status = 'pending'
    and (submitted_by is null or submitted_by = (select auth.uid()))
  );

create policy "ingestion_auth_select" on public.ingestion_submissions
  for select to authenticated using (true);

create policy "ingestion_auth_update" on public.ingestion_submissions
  for update to authenticated
  using (true)
  with check (moderation_status in ('pending', 'approved', 'rejected'));

-- Verification logs: anon can flag outdated; authenticated verifiers can read and record verifications
create policy "verification_logs_anon_flag" on public.verification_logs
  for insert to anon
  with check (action = 'flagged_outdated' and verifier_user_id is null);

create policy "verification_logs_auth_select" on public.verification_logs
  for select to authenticated using (true);

create policy "verification_logs_auth_insert" on public.verification_logs
  for insert to authenticated
  with check (verifier_user_id = (select auth.uid()));

-- Data API table grants
grant select on public.municipalities to anon, authenticated;
grant select on public.starter_paths to anon, authenticated;
grant select on public.starter_path_translations to anon, authenticated;

grant select on public.resources to anon;
grant select, insert, update on public.resources to authenticated;

grant select on public.resource_translations to anon;
grant select, insert, update on public.resource_translations to authenticated;

grant insert on public.ingestion_submissions to anon;
grant select, insert, update on public.ingestion_submissions to authenticated;

grant insert on public.verification_logs to anon;
grant select, insert on public.verification_logs to authenticated;

grant usage, select on all sequences in schema public to anon, authenticated;
