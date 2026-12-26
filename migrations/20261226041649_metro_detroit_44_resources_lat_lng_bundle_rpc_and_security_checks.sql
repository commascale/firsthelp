-- Migration #4: 44 verified Metro Detroit resources (all 5 languages), lat/lng coordinates,
-- single-round-trip get_hub_bundle() RPC, covering indexes (0 db lint warnings), and URL protocol checks.

create index if not exists ingestion_submissions_published_resource_idx
  on public.ingestion_submissions (published_resource_id);

alter table public.resources
  add column if not exists lat double precision,
  add column if not exists lng double precision,
  add column if not exists is_confidential_location boolean not null default false;

create index if not exists resources_verified_lookup_idx
  on public.resources (county, category, id)
  where status = 'verified';

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'resources_source_url_http_chk') then
    alter table public.resources add constraint resources_source_url_http_chk check (source_url ~ '^https?://[^\s@]+$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'resources_website_url_http_chk') then
    alter table public.resources add constraint resources_website_url_http_chk check (website_url is null or website_url ~ '^https?://[^\s@]+$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ingestion_source_url_http_chk') then
    alter table public.ingestion_submissions add constraint ingestion_source_url_http_chk check (source_url is null or source_url ~ '^https?://[^\s@]+$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ingestion_org_name_len_chk') then
    alter table public.ingestion_submissions add constraint ingestion_org_name_len_chk check (char_length(org_name) <= 200);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'ingestion_raw_text_len_chk') then
    alter table public.ingestion_submissions add constraint ingestion_raw_text_len_chk check (char_length(raw_text) <= 4000);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'verification_logs_note_len_chk') then
    alter table public.verification_logs add constraint verification_logs_note_len_chk check (note is null or char_length(note) <= 500);
  end if;
end $$;

-- Lock down verifier_profiles against self-escalation (C1) and allow admins to update display fields (H10)
drop policy if exists "verifier_profiles_insert_own" on public.verifier_profiles;
drop policy if exists "verifier_profiles_update_own" on public.verifier_profiles;

create policy "verifier_profiles_insert_own_contributor" on public.verifier_profiles
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and role = 'contributor'
  );

create policy "verifier_profiles_update_own_profile" on public.verifier_profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke update on public.verifier_profiles from authenticated;
grant update (display_name, organization) on public.verifier_profiles to authenticated;

-- Defense-in-depth function and sequence privileges (H10)
revoke execute on function private.is_verifier() from public, anon;
revoke usage, select on all sequences in schema public from anon;
grant usage, select on sequence public.verification_logs_id_seq to anon;

-- Prevent anon from probing unverified resource IDs via verification_logs FK (H10)
drop policy if exists "verification_logs_anon_flag" on public.verification_logs;
create policy "verification_logs_anon_flag_verified" on public.verification_logs
  for insert to anon
  with check (
    action = 'flagged_outdated'
    and verifier_user_id is null
    and exists (
      select 1 from public.resources r
      where r.id = resource_id and r.status = 'verified'
    )
  );

-- Restrict verifier submission updates to pending rows only (H10)
drop policy if exists "ingestion_verifier_update" on public.ingestion_submissions;
create policy "ingestion_verifier_update_pending" on public.ingestion_submissions
  for update to authenticated
  using (private.is_verifier() and moderation_status = 'pending')
  with check (
    private.is_verifier()
    and moderation_status in ('approved', 'rejected')
  );

-- Align resource_translations select policy with resources owner access (L4)
drop policy if exists "resource_translations_auth_select_verified_or_verifier" on public.resource_translations;
create policy "resource_translations_auth_select_verified_or_own" on public.resource_translations
  for select to authenticated
  using (
    private.is_verifier()
    or exists (
      select 1 from public.resources r
      where r.id = resource_id and (r.status = 'verified' or r.created_by = (select auth.uid()))
    )
  );


update public.resources set lat = 42.3125, lng = -83.1538 where slug = 'access-dearborn-welcome';
update public.resources set lat = 42.3534, lng = -83.0655 where slug = 'global-detroit-newcomer';
update public.resources set lat = 42.4449, lng = -83.1922 where slug = 'forgotten-harvest-food';
update public.resources set lat = 42.3536, lng = -83.0112 where slug = 'gleaners-food-bank';
update public.resources set lat = 42.4184, lng = -83.0908 where slug = 'detroit-recovery-project';
update public.resources set lat = 42.5535, lng = -82.9369 where slug = 'fan-hope-not-handcuffs-macomb';
update public.resources set lat = 42.3314, lng = -83.0458 where slug = 'cam-detroit-housing';
update public.resources set lat = 42.3396, lng = -83.0598 where slug = 'lakeshore-legal-aid';

insert into public.municipalities (slug, name, county, state, zip_prefixes) values
  ('sterling-heights', 'Sterling Heights', 'Macomb', 'MI', array['48310','48312','48313','48314']::text[]),
  ('troy', 'Troy', 'Oakland', 'MI', array['48083','48084','48085','48098']::text[]),
  ('mount-clemens', 'Mount Clemens', 'Macomb', 'MI', array['48043']::text[]),
  ('plymouth', 'Plymouth', 'Wayne', 'MI', array['48170']::text[]),
  ('west-bloomfield', 'West Bloomfield', 'Oakland', 'MI', array['48322','48323','48324']::text[]),
  ('southfield', 'Southfield', 'Oakland', 'MI', array['48033','48034','48075','48076']::text[]),
  ('dearborn-heights', 'Dearborn Heights', 'Wayne', 'MI', array['48125','48127']::text[]),
  ('royal-oak', 'Royal Oak', 'Oakland', 'MI', array['48067','48073']::text[])
on conflict (slug) do nothing;

insert into public.resources (
  slug, org_name, category, address, city, county, state, lat, lng, phone, website_url, source_url, source_type,
  hours_summary, is_free, no_id_required, walk_in, languages_spoken, status, last_verified_at
) values
  ('samaritas-new-american-detroit', 'Samaritas — New American Services (Detroit)', 'newcomer', '8131 E Jefferson Ave, Detroit, MI 48214', 'Detroit', 'Wayne', 'MI', 42.3526, -82.9922, '(313) 823-7700', 'https://www.samaritas.org/', 'https://www.samaritas.org/New-Americans', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Refugee & newcomer resettlement', true, true, false, array['en','ar','es','bs','bn']::text[], 'verified', now()),
  ('samaritas-new-american-troy', 'Samaritas — New American Legal Services (Troy)', 'newcomer', '2170 E Big Beaver Rd, Suite C, Troy, MI 48083', 'Troy', 'Oakland', 'MI', 42.5624, -83.1066, '(248) 663-8135', 'https://www.samaritas.org/', 'https://www.samaritas.org/New-Americans', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Immigration & citizenship clinics', true, true, false, array['en','ar','es']::text[], 'verified', now()),
  ('freedom-house-detroit', 'Freedom House Detroit', 'newcomer', '440 E Grand Blvd, Detroit, MI 48207', 'Detroit', 'Wayne', 'MI', 42.3469, -83.0054, '(313) 964-4320', 'https://www.freedomhousedetroit.org/', 'https://www.freedomhousedetroit.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Asylum shelter & free legal aid', true, true, false, array['en','ar','es','fr']::text[], 'verified', now()),
  ('la-sed-southwest-detroit', 'LA SED (Latin Americans for Social & Economic Development)', 'newcomer', '7150 W Vernor Hwy, Detroit, MI 48209', 'Detroit', 'Wayne', 'MI', 42.3137, -83.1201, '(313) 554-2025', 'https://lasedinc.org/', 'https://lasedinc.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Bilingual citizenship & family help', true, true, true, array['en','es']::text[], 'verified', now()),
  ('chaldean-community-foundation', 'Chaldean Community Foundation', 'newcomer', '3601 15 Mile Rd, Sterling Heights, MI 48310', 'Sterling Heights', 'Macomb', 'MI', 42.5499, -83.0715, '(586) 722-7253', 'https://www.chaldeanfoundation.org/', 'https://www.chaldeanfoundation.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Multilingual newcomer & ESL center', true, true, true, array['en','ar']::text[], 'verified', now()),
  ('international-institute-detroit', 'International Institute of Metropolitan Detroit', 'newcomer', '111 E Kirby St, Detroit, MI 48202', 'Detroit', 'Wayne', 'MI', 42.3607, -83.0642, '(313) 871-8600', 'https://www.iimd.org/', 'https://www.iimd.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · ESL, citizenship & immigration clinic', true, true, false, array['en','ar','es','bs','bn']::text[], 'verified', now()),
  ('jfs-west-bloomfield', 'Jewish Family Service of Metro Detroit (West Bloomfield)', 'newcomer', '6555 W Maple Rd, West Bloomfield, MI 48322', 'West Bloomfield', 'Oakland', 'MI', 42.5419, -83.3905, '(248) 592-2300', 'https://www.jfsdetroit.org/', 'https://www.jfsdetroit.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Immigration, mental health & transit', true, true, false, array['en','ru','ar','es']::text[], 'verified', now()),
  ('jfs-oak-park-office', 'Jewish Family Service — Oak Park Resource Office', 'newcomer', '25900 Greenfield Rd, Suite 405, Oak Park, MI 48237', 'Oak Park', 'Oakland', 'MI', 42.4793, -83.1995, '(248) 592-2319', 'https://www.jfsdetroit.org/', 'https://www.jfsdetroit.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · South Oakland immigration & family aid', true, true, false, array['en','ar','es','ru']::text[], 'verified', now()),
  ('focus-hope-food-center', 'Focus: HOPE Food Centers', 'food', '1300 Oakman Blvd, Detroit, MI 48238', 'Detroit', 'Wayne', 'MI', 42.3937, -83.1114, '(313) 494-4600', 'https://www.focushope.edu/', 'https://www.focushope.edu/programs/food-program/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 4:30 PM · Monthly free food boxes (60+ & families)', true, false, true, array['en','ar','es']::text[], 'verified', now()),
  ('capuchin-soup-kitchen-meldrum', 'Capuchin Soup Kitchen — Meldrum Community Center', 'food', '1264 Meldrum St, Detroit, MI 48207', 'Detroit', 'Wayne', 'MI', 42.3497, -83.0085, '(313) 579-2100', 'https://www.cskdetroit.org/', 'https://www.cskdetroit.org/', 'nonprofit_site', 'Mon–Sat hot breakfast & lunch · Walk-in, no questions asked', true, true, true, array['en','es']::text[], 'verified', now()),
  ('capuchin-services-center-pantry', 'Capuchin Services Center — Emergency Food & Clothing', 'food', '6333 Medbury St, Detroit, MI 48211', 'Detroit', 'Wayne', 'MI', 42.3712, -83.0273, '(313) 925-1370', 'https://www.cskdetroit.org/', 'https://www.cskdetroit.org/', 'nonprofit_site', 'Tue–Fri 9:00 AM – 4:00 PM · Free grocery pantry, coats & furniture', true, true, true, array['en','ar','es','bn']::text[], 'verified', now()),
  ('capuchin-conner-meals', 'Capuchin Soup Kitchen — Conner Community Center', 'food', '4390 Conner St, Detroit, MI 48215', 'Detroit', 'Wayne', 'MI', 42.3879, -82.9672, '(313) 579-2100', 'https://www.cskdetroit.org/', 'https://www.cskdetroit.org/', 'nonprofit_site', 'Mon–Sat hot meals & youth/family community programs', true, true, true, array['en']::text[], 'verified', now()),
  ('macomb-food-program', 'Macomb Food Program (60+ County Pantries)', 'food', '21885 Dunham Rd, Clinton Township, MI 48036', 'Clinton Township', 'Macomb', 'MI', 42.5966, -82.8781, '(586) 469-6004', 'https://macombfoodprogram.org/', 'https://macombfoodprogram.org/', 'county', 'Mon–Fri 8:30 AM – 5:00 PM · Connects to 60+ Macomb pantries', true, true, false, array['en','ar','es','bs']::text[], 'verified', now()),
  ('lighthouse-oakland-food', 'Lighthouse — Oakland County Emergency Food Pantry', 'food', '46156 Woodward Ave, Pontiac, MI 48342', 'Pontiac', 'Oakland', 'MI', 42.6331, -83.2896, '(248) 920-6000', 'https://www.lighthousemi.org/', 'https://www.lighthousemi.org/get-help/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 4:30 PM · Pantry, delivery & housing stability', true, true, true, array['en','es']::text[], 'verified', now()),
  ('pope-francis-day-center', 'Pope Francis Center — Day Center (Downtown Detroit)', 'housing', '438 Saint Antoine St, Detroit, MI 48226', 'Detroit', 'Wayne', 'MI', 42.3312, -83.0402, '(313) 964-2823', 'https://popefranciscenter.org/', 'https://popefranciscenter.org/', 'nonprofit_site', 'Mon–Sat 7:00 AM – 11:00 AM · Warm space, meals, showers, laundry', true, true, true, array['en','es']::text[], 'verified', now()),
  ('pope-francis-bridge-housing', 'Pope Francis Center — Bridge Housing Campus', 'housing', '2915 W Hancock St, Detroit, MI 48208', 'Detroit', 'Wayne', 'MI', 42.3496, -83.0906, '(313) 964-2823', 'https://popefranciscenter.org/', 'https://popefranciscenter.org/', 'nonprofit_site', 'Transitional studios, behavioral health & extreme-weather beds', true, true, false, array['en']::text[], 'verified', now()),
  ('cots-detroit-family-shelter', 'COTS Detroit (Coalition on Temporary Shelter)', 'housing', '26 Peterboro St, Suite 100, Detroit, MI 48201', 'Detroit', 'Wayne', 'MI', 42.3458, -83.0587, '(313) 831-3777', 'https://www.cotsdetroit.org/', 'https://www.cotsdetroit.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Family shelter & childcare support', true, true, false, array['en','es']::text[], 'verified', now()),
  ('mcrest-macomb-shelter', 'MCREST (Macomb County Emergency Shelter & Resource Center)', 'housing', '215 S Main St, Mount Clemens, MI 48043', 'Mount Clemens', 'Macomb', 'MI', 42.5944, -82.8805, '(586) 415-5101', 'https://www.mcrest.org/', 'https://www.mcrest.org/', 'nonprofit_site', 'Mon–Fri intake 9:00 AM – 4:00 PM · Macomb shelter, meals & laundry', true, true, true, array['en','ar']::text[], 'verified', now()),
  ('hope-shelters-pontiac', 'HOPE Shelters — Low-Barrier Adult & Medical Shelter', 'housing', '249 Baldwin Ave, Pontiac, MI 48342', 'Pontiac', 'Oakland', 'MI', 42.6438, -83.2962, '(248) 499-7345', 'https://www.hopeshelters.org/', 'https://www.hopeshelters.org/', 'nonprofit_site', 'Open nightly · Low-barrier adult shelter + hospital recuperative beds', true, true, true, array['en','es']::text[], 'verified', now()),
  ('haven-oakland-dv-shelter', 'HAVEN — Oakland County 24/7 Domestic Violence Shelter', 'housing', '801 Vanguard Dr, Pontiac, MI 48341', 'Pontiac', 'Oakland', 'MI', 42.6512, -83.3189, '(248) 334-1274', 'https://www.haven-oakland.org/', 'https://www.haven-oakland.org/', 'nonprofit_site', '24/7 Crisis Line & Confidential Safe Shelter · Free advocacy', true, true, false, array['en','es','ar']::text[], 'verified', now()),
  ('turning-point-macomb-dv', 'Turning Point — Macomb County 24/7 Domestic Violence Shelter', 'housing', '76 S Main St, Mount Clemens, MI 48043', 'Mount Clemens', 'Macomb', 'MI', 42.5961, -82.8808, '(586) 463-6990', 'https://turningpointmacomb.org/', 'https://turningpointmacomb.org/', 'nonprofit_site', '24/7 Confidential Crisis Helpline & Emergency Safe Shelter', true, true, false, array['en','ar','es']::text[], 'verified', now()),
  ('first-step-wayne-dv', 'First Step — Wayne County 24/7 Domestic Violence Helpline', 'housing', '44567 Pinetree Dr, Plymouth, MI 48170', 'Plymouth', 'Wayne', 'MI', 42.3714, -83.4822, '(734) 722-6800', 'https://www.firststep-mi.org/', 'https://www.firststep-mi.org/', 'nonprofit_site', '24/7 Helpline & Safe Shelter across Wayne County (incl. Dearborn)', true, true, false, array['en','ar','es','bn']::text[], 'verified', now()),
  ('thaw-utility-shutoff-fund', 'THAW (The Heat and Warmth Fund)', 'housing', '3031 W Grand Blvd, Suite 660, Detroit, MI 48202', 'Detroit', 'Wayne', 'MI', 42.3693, -83.0736, '(800) 866-8429', 'https://thawfund.org/', 'https://thawfund.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Emergency heat & electric bill relief', true, false, false, array['en','ar','es']::text[], 'verified', now()),
  ('wayne-metro-caa', 'Wayne Metro Community Action Agency', 'housing', '7310 Woodward Ave, Suite 800, Detroit, MI 48202', 'Detroit', 'Wayne', 'MI', 42.3717, -83.0738, '(313) 873-6000', 'https://www.waynemetro.org/', 'https://www.waynemetro.org/', 'municipal', 'Mon–Fri 8:00 AM – 5:00 PM · Water, rent, tax & eviction relief', true, false, false, array['en','ar','es']::text[], 'verified', now()),
  ('olhsa-oakland-housing-aid', 'OLHSA — Oakland Livingston Human Service Agency', 'housing', '196 Cesar E Chavez Ave, Pontiac, MI 48342', 'Pontiac', 'Oakland', 'MI', 42.6395, -83.2966, '(248) 209-2600', 'https://www.olhsa.org/', 'https://www.olhsa.org/', 'county', 'Mon–Fri 8:00 AM – 4:30 PM · Oakland rent, water & heating relief', true, false, false, array['en','es']::text[], 'verified', now()),
  ('macomb-community-action', 'Macomb Community Action — Utility, Rent & Family Aid', 'housing', '21885 Dunham Rd, Suite 10, Clinton Township, MI 48036', 'Clinton Township', 'Macomb', 'MI', 42.5968, -82.8779, '(586) 469-6999', 'https://www.macombgov.org/departments/macomb-community-action', 'https://www.macombgov.org/departments/macomb-community-action', 'county', 'Mon–Fri 8:30 AM – 5:00 PM · Macomb utility, rent & senior rides', true, false, false, array['en','ar','bs']::text[], 'verified', now()),
  ('dwihn-wayne-24-7-helpline', 'DWIHN (Detroit Wayne Integrated Health Network) 24/7 Helpline', 'addiction', '8726 Woodward Ave, Detroit, MI 48202', 'Detroit', 'Wayne', 'MI', 42.3788, -83.0764, '(800) 241-4949', 'https://www.dwihn.org/', 'https://www.dwihn.org/', 'county', '24/7 Free Crisis, Detox & Behavioral Health Access Line', true, true, false, array['en','ar','es','bn']::text[], 'verified', now()),
  ('mariners-inn-detroit', 'Mariners Inn Detroit — Recovery & Shelter Center', 'addiction', '445 Ledyard St, Detroit, MI 48201', 'Detroit', 'Wayne', 'MI', 42.3418, -83.0592, '(313) 962-9446', 'https://www.marinersinn.org/', 'https://www.marinersinn.org/', 'nonprofit_site', '24/7 Intake · Residential addiction treatment & recovery housing', true, true, true, array['en']::text[], 'verified', now()),
  ('salvation-army-harbor-light-detroit', 'Salvation Army Harbor Light Detroit — 24/7 Medical Detox', 'addiction', '3737 Lawton St, Detroit, MI 48208', 'Detroit', 'Wayne', 'MI', 42.3401, -83.0897, '(313) 361-6136', 'https://centralusa.salvationarmy.org/detroitharborlight', 'https://centralusa.salvationarmy.org/detroitharborlight', 'nonprofit_site', '24/7 Medical Detox & Inpatient Substance Use Treatment', true, true, true, array['en','es']::text[], 'verified', now()),
  ('ochn-oakland-24-7-crisis', 'Oakland Community Health Network (OCHN) 24/7 Crisis & Recovery', 'addiction', '5505 Corporate Dr, Troy, MI 48098', 'Troy', 'Oakland', 'MI', 42.5993, -83.1494, '(888) 238-0611', 'https://www.oaklandchn.org/', 'https://www.oaklandchn.org/', 'county', '24/7 Oakland County Crisis & Substance Use Access Line', true, true, false, array['en','ar','es']::text[], 'verified', now()),
  ('mccmh-macomb-24-7-crisis', 'Macomb County Community Mental Health (MCCMH) 24/7 Crisis', 'addiction', '19800 Hall Rd, Clinton Township, MI 48038', 'Clinton Township', 'Macomb', 'MI', 42.6263, -82.9195, '(586) 307-9100', 'https://www.mccmh.net/', 'https://www.mccmh.net/', 'county', '24/7 Macomb Crisis & Substance Use Recovery Helpline', true, true, false, array['en','ar','bs','es']::text[], 'verified', now()),
  ('huda-free-clinic-detroit', 'HUDA Clinic — Free Primary, Dental, Vision & Pharmacy', 'health', '13240 Woodrow Wilson St, Detroit, MI 48238', 'Detroit', 'Wayne', 'MI', 42.3935, -83.1045, '(313) 865-8446', 'https://www.hudaclinic.org/', 'https://www.hudaclinic.org/', 'nonprofit_site', 'Tue, Thu & Sat clinics · 100% free care & on-site pharmacy', true, true, false, array['en','ar','bn','es']::text[], 'verified', now()),
  ('chass-center-detroit', 'CHASS Center (Community Health & Social Services)', 'health', '5635 W Fort St, Detroit, MI 48209', 'Detroit', 'Wayne', 'MI', 42.3075, -83.1046, '(313) 849-3920', 'https://www.chasscenter.org/', 'https://www.chasscenter.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · Bilingual medical, prenatal, pediatric & WIC', true, true, true, array['en','es','ar']::text[], 'verified', now()),
  ('gary-burnstein-clinic-pontiac', 'Dr. Gary Burnstein Community Health Clinic', 'health', '45580 Woodward Ave, Pontiac, MI 48341', 'Pontiac', 'Oakland', 'MI', 42.6254, -83.2837, '(248) 309-3752', 'https://garyburnsteinclinic.org/', 'https://garyburnsteinclinic.org/', 'nonprofit_site', 'Mon–Thu 9:00 AM – 4:00 PM · 100% free Oakland medical & dental', true, false, false, array['en','es']::text[], 'verified', now()),
  ('mirc-detroit-legal', 'Michigan Immigrant Rights Center (MIRC) — Detroit Office', 'legal', '7700 Second Ave, Suite 603, Detroit, MI 48202', 'Detroit', 'Wayne', 'MI', 42.3712, -83.0781, '(734) 239-6863', 'https://michiganimmigrant.org/', 'https://michiganimmigrant.org/', 'nonprofit_site', 'Mon–Thu phone intake · Free immigration legal defense & workers'' rights', true, true, false, array['en','ar','es','bn']::text[], 'verified', now()),
  ('udm-law-immigration-clinic', 'University of Detroit Mercy Law — Immigration & Housing Clinics', 'legal', '651 E Jefferson Ave, Detroit, MI 48226', 'Detroit', 'Wayne', 'MI', 42.3304, -83.0389, '(313) 596-0200', 'https://law.udmercy.edu/', 'https://law.udmercy.edu/academics/clinical-program/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Free law-school legal representation', true, true, false, array['en','ar','es']::text[], 'verified', now()),
  ('michigan-211-se-mi', 'United Way for Southeastern Michigan — 2-1-1 Helpline', 'housing', '3011 W Grand Blvd, Suite 500, Detroit, MI 48202', 'Detroit', 'Wayne', 'MI', 42.369, -83.0731, '211', 'https://unitedwaysem.org/', 'https://unitedwaysem.org/get-help/', 'nonprofit_site', '24/7/365 live multilingual helpline (180+ languages)', true, true, false, array['en','ar','es','bs','bn']::text[], 'verified', now()),
  ('wayne-county-wic-dearborn', 'Wayne County Health — Free WIC Nutrition (Wayne & Dearborn)', 'food', '33030 Van Born Rd, Wayne, MI 48184', 'Wayne', 'Wayne', 'MI', 42.2699, -83.364, '(800) 262-4784', 'https://www.waynecounty.com/', 'https://www.waynecounty.com/departments/hhvs/wellness/wic.aspx', 'county', 'Mon–Fri 8:00 AM – 4:30 PM · Free formula, milk & produce for moms/kids <5', true, false, false, array['en','ar','es','bn']::text[], 'verified', now()),
  ('oakland-county-health-pontiac', 'Oakland County Health Division — Free Vaccines, WIC & Narcan', 'health', '1200 N Telegraph Rd, Bldg 34E, Pontiac, MI 48341', 'Pontiac', 'Oakland', 'MI', 42.6584, -83.3321, '(800) 848-5533', 'https://www.oakgov.com/community/health', 'https://www.oakgov.com/community/health', 'county', 'Mon–Fri 8:30 AM – 5:00 PM · Free Narcan, vaccines, WIC & testing', true, true, true, array['en','es','ar']::text[], 'verified', now()),
  ('macomb-county-health-warren', 'Macomb County Health Dept — Southeast Center (Warren)', 'health', '27690 Van Dyke Ave, Suite B, Warren, MI 48093', 'Warren', 'Macomb', 'MI', 42.4959, -83.0279, '(586) 465-8090', 'https://www.macombgov.org/departments/health-department', 'https://www.macombgov.org/departments/health-department', 'county', 'Mon–Fri 8:30 AM – 5:00 PM · WIC, free Narcan & immunizations', true, true, true, array['en','ar','bs','bn']::text[], 'verified', now()),
  ('hamtramck-public-library-esl', 'Hamtramck Public Library — Free ESL, Computers & Welcome Desk', 'newcomer', '2360 Caniff St, Hamtramck, MI 48212', 'Hamtramck', 'Wayne', 'MI', 42.3982, -83.0589, '(313) 365-7050', 'https://hamtramcklibrary.org/', 'https://hamtramcklibrary.org/', 'municipal', 'Mon–Sat · Free Wi-Fi, printing, ESL & Arabic/Bengali/Bosnian books', true, true, true, array['en','ar','bn','bs']::text[], 'verified', now()),
  ('dearborn-public-library-welcome', 'Dearborn Public Library (Henry Ford Centennial) — ESL & Citizenship', 'newcomer', '16301 Michigan Ave, Dearborn, MI 48126', 'Dearborn', 'Wayne', 'MI', 42.3184, -83.2041, '(313) 943-2330', 'https://dearbornlibrary.org/', 'https://dearbornlibrary.org/', 'municipal', 'Mon–Sat · Free ESL classes, citizenship corners & public computers', true, true, true, array['en','ar']::text[], 'verified', now()),
  ('detroit-public-library-main', 'Detroit Public Library — Career, ESL & Digital Access Hub', 'newcomer', '5201 Woodward Ave, Detroit, MI 48202', 'Detroit', 'Wayne', 'MI', 42.3587, -83.0667, '(313) 481-1300', 'https://detroitpubliclibrary.org/', 'https://detroitpubliclibrary.org/', 'municipal', 'Mon–Sat · Free computers, resume help, warming space & ESL', true, true, true, array['en','ar','es']::text[], 'verified', now()),
  ('next-distro-michigan-narcan', 'NEXT Distro Michigan — Free Discreet Mail-Order Narcan', 'addiction', 'Statewide Free Mail Delivery — Metro Detroit, MI', 'Detroit', 'Wayne', 'MI', 42.339, -83.0485, null, 'https://nextdistro.org/michigan', 'https://nextdistro.org/michigan', 'nonprofit_site', '24/7 online request · Mailed free in plain discreet envelope', true, true, false, array['en','es']::text[], 'verified', now()),
  ('detroit-eviction-defense-ucchc', 'United Community Housing Coalition (UCHC) — Eviction & Foreclosure', 'legal', '2727 Second Ave, Suite 313, Detroit, MI 48201', 'Detroit', 'Wayne', 'MI', 42.3398, -83.0596, '(313) 963-3310', 'https://www.uchcdetroit.org/', 'https://www.uchcdetroit.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Free tenant eviction & tax foreclosure help', true, true, true, array['en','es','ar']::text[], 'verified', now()),
  ('michigan-legal-help-portal', 'Michigan Legal Help — Free Self-Help Legal Forms & Guides', 'legal', 'Statewide Online Resource — Wayne, Oakland & Macomb, MI', 'Detroit', 'Wayne', 'MI', 42.335, -83.052, null, 'https://michiganlegalhelp.org/', 'https://michiganlegalhelp.org/', 'nonprofit_site', '24/7 free online guides in English, Spanish & Arabic', true, true, false, array['en','ar','es']::text[], 'verified', now()),
  ('matrix-human-services-detroit', 'Matrix Human Services — Youth, Senior & Family Support Center', 'food', '13560 E McNichols Rd, Detroit, MI 48205', 'Detroit', 'Wayne', 'MI', 42.4201, -82.9873, '(313) 526-4000', 'https://www.matrixhumanservices.org/', 'https://www.matrixhumanservices.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Food pantry, Head Start & youth housing', true, true, true, array['en']::text[], 'verified', now()),
  ('covenant-house-michigan-youth', 'Covenant House Michigan — 24/7 Youth Shelter (Ages 18–24)', 'housing', '2959 Martin Luther King Jr Blvd, Detroit, MI 48208', 'Detroit', 'Wayne', 'MI', 42.3422, -83.0844, '(313) 463-2000', 'https://covenanthousemi.org/', 'https://covenanthousemi.org/', 'nonprofit_site', '24/7 Walk-In Shelter & Meals for Young Adults 18–24', true, true, true, array['en','es']::text[], 'verified', now())
on conflict (slug) do update set
  lat = excluded.lat, lng = excluded.lng, phone = excluded.phone,
  source_url = excluded.source_url, hours_summary = excluded.hours_summary;

with r as (select id, slug from public.resources)
insert into public.resource_translations (resource_id, lang, title, plain_summary, what_to_bring, how_to_start_steps)
select r.id, t.lang, t.title, t.plain_summary, t.what_to_bring, t.steps
from r
join (values
  ('samaritas-new-american-detroit', 'en', 'Samaritas — Refugee & Newcomer Resettlement', 'Free refugee resettlement, housing navigation, ESL referrals, employment placement, and interpreter support.', 'Bring any immigration papers if you have them; none required for an initial phone call.', '["Call (313) 823-7700 and ask for New American Services", "Request an interpreter in your language", "Schedule your free newcomer welcome intake"]'::jsonb),
  ('samaritas-new-american-detroit', 'ar', 'ساماريتاس — إعادة توطين اللاجئين والقادمين الجدد', 'دعم مجاني للقادمين الجدد واللاجئين: السكن، التوظيف، الإنجليزية، والترجمة الفورية.', 'أحضر أوراق الهجرة إن وُجدت؛ لا يلزم أي مستند للمكالمة الأولى.', '["اتصل على 7700-823 (313) واطلب خدمات القادمين الجدد", "اطلب مترجماً فورياً باللغة العربية", "احجز موعد استقبال مجاني"]'::jsonb),
  ('samaritas-new-american-detroit', 'es', 'Samaritas — Reasentamiento de Refugiados y Recién Llegados', 'Apoyo gratuito de vivienda, empleo, clases de inglés e intérpretes para recién llegados.', 'Traiga documentos migratorios si los tiene; no se requieren para llamar.', '["Llame al (313) 823-7700 y pida New American Services", "Solicite intérprete en español", "Programe su cita gratuita de bienvenida"]'::jsonb),
  ('samaritas-new-american-detroit', 'bs', 'Samaritas — Podrška za izbjeglice i nove stanovnike', 'Besplatna pomoć za smještaj, zapošljavanje, kurseve engleskog i prevodilačku podršku.', 'Ponesite papire ako ih imate; za prvi poziv dokumenti nisu potrebni.', '["Nazovite (313) 823-7700 i tražite New American Services", "Zatražite prevodioca na bosanski jezik", "Zakažite besplatan prijemni razgovor"]'::jsonb),
  ('samaritas-new-american-detroit', 'bn', 'সামারিটাস — শরণার্থী ও নতুন আগতদের পুনর্বাসন সহায়তা', 'নতুনদের জন্য বিনামূল্যে আবাসন নির্দেশনা, চাকরি, ইংরেজি ক্লাস ও দোভাষী সহায়তা।', 'ইমিগ্রেশন কাগজ থাকলে সাথে রাখুন; প্রথম কলে কোনো কাগজ লাগবে না।', '["(313) 823-7700 নম্বরে কল করে New American Services চান", "বাংলা দোভাষীর সহায়তা চান", "বিনামূল্যে প্রথম সাক্ষাতের সময় নিন"]'::jsonb),
  ('samaritas-new-american-troy', 'en', 'Samaritas Troy — Immigration & Citizenship Support', 'Low-cost and free immigration legal help for green cards, naturalization, and family petitions in Oakland County.', 'No ID needed to call and ask about free legal eligibility.', '["Call (248) 663-8135 for Troy New American Legal Services", "Share your status question confidentially", "Get booked with an accredited representative"]'::jsonb),
  ('samaritas-new-american-troy', 'ar', 'ساماريتاس تروي — دعم الهجرة والجنسية', 'مساعدة قانونية مجانية أو مخفضة لطلبات الإقامة الدائمة والجنسية ولمّ الشمل في مقاطعة أوكلاند.', 'لا يلزم تقديم هوية للاتصال والاستفسار.', '["اتصل على 8135-663 (248) لمكتب تروي القانوني", "اشرح سؤالك بسرية تامة", "احصل على موعد مع مستشار معتمد"]'::jsonb),
  ('samaritas-new-american-troy', 'es', 'Samaritas Troy — Apoyo de Inmigración y Ciudadanía', 'Ayuda legal migratoria gratuita o de bajo costo para residencia, ciudadanía y peticiones familiares en Oakland.', 'No necesita identificación para llamar.', '["Llame al (248) 663-8135 en Troy", "Explique su consulta con confidencialidad", "Reciba cita con representante acreditado"]'::jsonb),
  ('samaritas-new-american-troy', 'bs', 'Samaritas Troy — Imigraciona i podrška za državljanstvo', 'Besplatna ili povoljna pravna pomoć za zelenu kartu, državljanstvo i spajanje porodice u okrugu Oakland.', 'Lična karta nije potrebna za telefonski poziv.', '["Nazovite (248) 663-8135 za ured u Troyu", "Povjerljivo opišite svoje pitanje", "Dobijte termin kod ovlaštenog savjetnika"]'::jsonb),
  ('samaritas-new-american-troy', 'bn', 'সামারিটাস ট্রয় — ইমিগ্রেশন ও নাগরিকত্ব সহায়তা', 'ওকল্যান্ড কাউন্টিতে গ্রিন কার্ড, নাগরিকত্ব ও পারিবারিক আবেদনের জন্য বিনামূল্যে বা স্বল্পমূল্যের আইনি সহায়তা।', 'কল করে তথ্য জানতে পরিচয়পত্র লাগবে না।', '["(248) 663-8135 নম্বরে কল করুন", "গোপনে আপনার প্রশ্ন জানান", "অনুমোদিত প্রতিনিধির সাথে অ্যাপয়েন্টমেন্ট নিন"]'::jsonb),
  ('freedom-house-detroit', 'en', 'Freedom House Detroit — Asylum Seeker Shelter & Legal Aid', 'Transitional housing, meals, medical navigation, and free asylum legal representation for survivors fleeing persecution.', 'No US ID required. Call for confidential asylum intake screening.', '["Call (313) 964-4320", "Tell intake you are seeking asylum support in Detroit", "Receive confidential housing and legal screening"]'::jsonb),
  ('freedom-house-detroit', 'ar', 'فريدوم هاوس ديترويت — مأوى ودعم قانوني لطالبي اللجوء', 'سكن انتقالي ووجبات ورعاية صحية وتمثيل قانوني مجاني لطالبي اللجوء الفارين من الاضطهاد.', 'لا يُشترط وجود هوية أمريكية. اتصل للاستشارة السرية.', '["اتصل على 4320-964 (313)", "أخبر القسم أنك تبحث عن دعم لطالبي اللجوء", "احصل على تقييم سري للسكن والمساعدة القانونية"]'::jsonb),
  ('freedom-house-detroit', 'es', 'Freedom House Detroit — Refugio y Ayuda Legal para Solicitantes de Asilo', 'Vivienda temporal, alimentos, apoyo médico y defensa legal gratuita de asilo.', 'No requiere identificación de EE. UU.', '["Llame al (313) 964-4320", "Indique que solicita apoyo de asilo", "Reciba evaluación confidencial de refugio y ayuda legal"]'::jsonb),
  ('freedom-house-detroit', 'bs', 'Freedom House Detroit — Sklonište i pravna pomoć za tražioce azila', 'Privremeni smještaj, obroci, zdravstvena podrška i besplatno pravno zastupanje za tražioce azila.', 'Američki dokumenti nisu potrebni.', '["Nazovite (313) 964-4320", "Recite da tražite podršku za azil", "Dobijte povjerljivu procjenu za smještaj i pravnu pomoć"]'::jsonb),
  ('freedom-house-detroit', 'bn', 'ফ্রিডম হাউস ডেট্রয়েট — আশ্রয়প্রার্থীদের আবাসন ও আইনি সহায়তা', 'নির্যাতন থেকে পালিয়ে আসা আশ্রয়প্রার্থীদের জন্য অস্থায়ী আবাসন, খাবার এবং বিনামূল্যে অ্যাসাইলাম আইনি সহায়তা।', 'মার্কিন পরিচয়পত্র লাগবে না। গোপনীয় স্ক্রিনিংয়ের জন্য কল করুন।', '["(313) 964-4320 নম্বরে কল করুন", "আশ্রয়প্রার্থী সহায়তার কথা জানান", "গোপনীয় আবাসন ও আইনি স্ক্রিনিং নিন"]'::jsonb),
  ('la-sed-southwest-detroit', 'en', 'LA SED Southwest Detroit — Bilingual Family & Citizenship Center', 'Bilingual Spanish/English social services, citizenship preparation, senior & youth support, and job referrals in Southwest Detroit.', 'Walk in without an ID for general family navigation.', '["Walk in to 7150 W Vernor Hwy or call (313) 554-2025", "Ask for bilingual family or citizenship services", "Connect to free Southwest Detroit resources"]'::jsonb),
  ('la-sed-southwest-detroit', 'ar', 'لا سيد جنوب غرب ديترويت — مركز دعم الأسر والجنسية', 'خدمات اجتماعية وإعداد للجنسية ودعم للشباب وكبار السن وإحالات وظيفية في جنوب غرب ديترويت.', 'يمكن الحضور مباشرة دون هوية للاستشارة العامة.', '["زر 7150 W Vernor Hwy أو اتصل على 2025-554 (313)", "اطلب خدمات الأسر أو الإعداد للجنسية", "تواصل مع الموارد المحلية المجانية"]'::jsonb),
  ('la-sed-southwest-detroit', 'es', 'LA SED Suroeste de Detroit — Centro Bilingüe Familiar y Ciudadanía', 'Servicios sociales en español, preparación para ciudadanía, apoyo a familias, jóvenes y adultos mayores.', 'Puede llegar sin identificación para orientación general.', '["Acuda a 7150 W Vernor Hwy o llame al (313) 554-2025", "Pida servicios bilingües o de ciudadanía", "Reciba apoyo gratuito en el suroeste de Detroit"]'::jsonb),
  ('la-sed-southwest-detroit', 'bs', 'LA SED Jugozapadni Detroit — Porodični centar i priprema za državljanstvo', 'Socijalna podrška, priprema za državljanstvo, pomoć porodicama i zapošljavanje u jugozapadnom Detroitu.', 'Možete doći bez lične karte za osnovne informacije.', '["Dođite na 7150 W Vernor Hwy ili nazovite (313) 554-2025", "Tražite podršku za porodice ili državljanstvo", "Povežite se sa lokalnim programima"]'::jsonb),
  ('la-sed-southwest-detroit', 'bn', 'LA SED সাউথওয়েস্ট ডেট্রয়েট — পরিবার ও নাগরিকত্ব সহায়তা কেন্দ্র', 'সাউথওয়েস্ট ডেট্রয়েটে সামাজিক সেবা, নাগরিকত্ব প্রস্তুতি, পরিবার সহায়তা এবং চাকরির রেফারেল।', 'সাধারণ পরামর্শের জন্য পরিচয়পত্র ছাড়াই সরাসরি যেতে পারেন।', '["7150 W Vernor Hwy তে যান বা (313) 554-2025 কল করুন", "পরিবার বা নাগরিকত্ব সহায়তা চান", "বিনামূল্যে স্থানীয় সহায়তায় যুক্ত হন"]'::jsonb),
  ('chaldean-community-foundation', 'en', 'Chaldean Community Foundation — Macomb Newcomer, ESL & Health Hub', 'Open to all residents: free ESL classes, citizenship prep, benefits enrollment, mental health, and career help in Sterling Heights.', 'Walk in with no ID required for first welcome intake.', '["Visit 3601 15 Mile Rd in Sterling Heights or call (586) 722-7253", "Ask for Newcomer Case Management or ESL", "Get connected to free classes, benefits, or job coaching"]'::jsonb),
  ('chaldean-community-foundation', 'ar', 'مؤسسة الجالية الكلدانية — مركز القادمين الجدد في ستيرلنغ هايتس', 'مفتوح للجميع: دروس إنجليزية مجانية، إعداد للجنسية، التسجيل في المساعدات، صحة نفسية وتدريب مهني في مقاطعة ماكومب.', 'يمكن الحضور مباشرة دون هوية للاستقبال الأول.', '["تفضل إلى 3601 15 Mile Rd أو اتصل على 7253-722 (586)", "اطلب إدارة حالات القادمين الجدد أو دروس الإنجليزية", "استفد من البرامج المجانية بالعربية والإنجليزية"]'::jsonb),
  ('chaldean-community-foundation', 'es', 'Chaldean Community Foundation — Centro de Bienvenida y ESL en Macomb', 'Abierto a toda la comunidad: clases de inglés gratis, ciudadanía, inscripción en beneficios y empleo en Sterling Heights.', 'Puede acudir sin identificación para la primera orientación.', '["Visite 3601 15 Mile Rd o llame al (586) 722-7253", "Pida orientación para recién llegados o ESL", "Conéctese con clases y beneficios gratis"]'::jsonb),
  ('chaldean-community-foundation', 'bs', 'Chaldean Community Foundation — Centar za nove stanovnike i ESL u Macombu', 'Otvoreno za sve: besplatni ESL kursevi, priprema za državljanstvo, prijava za beneficije i pomoć za posao u Sterling Heightsu.', 'Možete doći bez lične karte na prvi razgovor.', '["Posjetite 3601 15 Mile Rd ili nazovite (586) 722-7253", "Zatražite ESL ili podršku za nove stanovnike", "Uključite se u besplatne lokalne programe"]'::jsonb),
  ('chaldean-community-foundation', 'bn', 'ক্যালডিয়ান কমিউনিটি ফাউন্ডেশন — ম্যাকম্ব নতুন আগত ও ESL কেন্দ্র', 'সবার জন্য উন্মুক্ত: স্টার্লিং হাইটসে বিনামূল্যে ইংরেজি ক্লাস, নাগরিকত্ব প্রস্তুতি, সরকারি সুবিধা এবং চাকরির সহায়তা।', 'প্রথম পরামর্শের জন্য পরিচয়পত্র লাগবে না।', '["3601 15 Mile Rd এ যান বা (586) 722-7253 কল করুন", "নতুন আগতদের সহায়তা বা ESL ক্লাস চান", "বিনামূল্যে ক্লাস ও সুবিধায় নাম লেখান"]'::jsonb),
  ('international-institute-detroit', 'en', 'International Institute of Metro Detroit — ESL & Immigration Help', 'Historic Detroit welcome hub offering ESL classes, citizenship tutoring, accredited immigration legal help, and translation.', 'No ID needed to call for class schedules or intake.', '["Call (313) 871-8600", "Ask for ESL classes or immigration legal clinic intake", "Schedule a welcome appointment in Midtown Detroit"]'::jsonb),
  ('international-institute-detroit', 'ar', 'المعهد الدولي لديترويت الكبرى — دروس الإنجليزية والهجرة', 'مركز تاريخي يقدم دروس اللغة الإنجليزية، التحضير للجنسية، خدمات الهجرة القانونية والترجمة في ميدتاون ديترويت.', 'لا يلزم تقديم هوية للاستفسار عن الجداول.', '["اتصل على 8600-871 (313)", "اطلب جدول دروس الإنجليزية أو العيادة القانونية", "احجز موعدك في ميدتاون ديترويت"]'::jsonb),
  ('international-institute-detroit', 'es', 'Instituto Internacional de Metro Detroit — Inglés e Inmigración', 'Clases de inglés (ESL), tutoría de ciudadanía, ayuda legal migratoria acreditada y traducciones en Midtown Detroit.', 'No necesita identificación para llamar.', '["Llame al (313) 871-8600", "Pregunte por clases de ESL o clínica de inmigración", "Programe su cita en Midtown Detroit"]'::jsonb),
  ('international-institute-detroit', 'bs', 'International Institute of Metro Detroit — ESL i imigraciona podrška', 'Kursevi engleskog jezika, priprema za državljanstvo, imigraciono savjetovanje i prevodi u Midtown Detroitu.', 'Dokumenti nisu potrebni za poziv i informacije.', '["Nazovite (313) 871-8600", "Pitajte za ESL kurseve ili pravnu kliniku", "Zakažite termin u Midtown Detroitu"]'::jsonb),
  ('international-institute-detroit', 'bn', 'ইন্টারন্যাশনাল ইনস্টিটিউট অব মেট্রো ডেট্রয়েট — ESL ও ইমিগ্রেশন সহায়তা', 'মিডটাউন ডেট্রয়েটে ইংরেজি ক্লাস, নাগরিকত্ব টিউটরিং, অনুমোদিত ইমিগ্রেশন আইনি সহায়তা ও অনুবাদ।', 'ক্লাসের সময় জানতে কোনো পরিচয়পত্র লাগবে না।', '["(313) 871-8600 নম্বরে কল করুন", "ESL ক্লাস বা ইমিগ্রেশন ক্লিনিকের তথ্য চান", "অ্যাপয়েন্টমেন্ট নির্ধারণ করুন"]'::jsonb),
  ('jfs-west-bloomfield', 'en', 'Jewish Family Service — Oakland Immigration, Food & Family Help', 'Open to people of all faiths: immigration assistance (248-592-2319), emergency financial aid, counseling, and rides in Oakland County.', 'No ID required to call the Resource Center at (248) 592-2300.', '["Call (248) 592-2300 (or 248-592-2319 for immigration)", "Ask for the Resource Center navigator", "Get matched to Oakland County family or newcomer support"]'::jsonb),
  ('jfs-west-bloomfield', 'ar', 'خدمة الأسرة اليهودية في أوكلاند — مساعدة شاملة لجميع السكان', 'مفتوح للجميع من كل الأديان: مساعدة الهجرة، الدعم المالي الطارئ، الاستشارات والمواصلات في مقاطعة أوكلاند.', 'لا يلزم تقديم هوية عند الاتصال بمركز الموارد.', '["اتصل على 2300-592 (248) أو 2319-592-248 للهجرة", "اطلب مرشد مركز الموارد", "احصل على توجيه مجاني في مقاطعة أوكلاند"]'::jsonb),
  ('jfs-west-bloomfield', 'es', 'Jewish Family Service — Apoyo de Inmigración y Familias en Oakland', 'Abierto a todas las personas: ayuda migratoria (248-592-2319), apoyo de emergencia, consejería y transporte en Oakland.', 'No requiere identificación para llamar.', '["Llame al (248) 592-2300", "Pida hablar con el Centro de Recursos", "Reciba apoyo familiar o migratorio en Oakland"]'::jsonb),
  ('jfs-west-bloomfield', 'bs', 'Jewish Family Service — Podrška za porodice i doseljenike (Oakland)', 'Otvoreno za sve građane: imigraciona pomoć (248-592-2319), hitna podrška, savjetovanje i prevoz u okrugu Oakland.', 'Lična karta nije potrebna za telefonski poziv.', '["Nazovite (248) 592-2300", "Zatražite Resource Center koordinatora", "Dobijte podršku za porodicu u okrugu Oakland"]'::jsonb),
  ('jfs-west-bloomfield', 'bn', 'জুয়িশ ফ্যামিলি সার্ভিস — ওকল্যান্ড ইমিগ্রেশন ও পরিবার সহায়তা', 'সব ধর্মের মানুষের জন্য উন্মুক্ত: ওকল্যান্ড কাউন্টিতে ইমিগ্রেশন সহায়তা, জরুরি অনুদান, কাউন্সেলিং ও যাতায়াত সহায়তা।', 'কল করতে কোনো পরিচয়পত্র লাগবে না।', '["(248) 592-2300 নম্বরে কল করুন", "রিসোর্স সেন্টার নেভিগেটর চান", "ওকল্যান্ড কাউন্টির সহায়তায় যুক্ত হন"]'::jsonb),
  ('jfs-oak-park-office', 'en', 'JFS Oak Park — South Oakland Citizenship & Benefits Navigation', 'Convenient South Oakland office helping residents apply for benefits, citizenship, and emergency household support.', 'Call first to schedule an appointment; no ID needed to inquire.', '["Call (248) 592-2319", "Request an Oak Park office appointment", "Bring any letters you need help translating or filing"]'::jsonb),
  ('jfs-oak-park-office', 'ar', 'مكتب أوك بارك للمساعدة — التوجيه للمساعدات والجنسية', 'مكتب قريب في جنوب أوكلاند لمساعدة السكان في التقديم للمساعدات والجنسية والدعم الأسري الطارئ.', 'اتصل مسبقاً لحجز موعد؛ لا يلزم هوية للاستفسار.', '["اتصل على 2319-592 (248)", "اطلب موعداً في مكتب أوك بارك", "أحضر أي خطابات تحتاج مساعدة في تقديمها"]'::jsonb),
  ('jfs-oak-park-office', 'es', 'JFS Oak Park — Ciudadanía y Beneficios en el Sur de Oakland', 'Oficina en Oak Park que ayuda con beneficios públicos, ciudadanía y apoyo familiar de emergencia.', 'Llame primero para cita; no se exige identificación para consultar.', '["Llame al (248) 592-2319", "Pida cita en la oficina de Oak Park", "Traiga cartas con las que necesite ayuda"]'::jsonb),
  ('jfs-oak-park-office', 'bs', 'JFS Oak Park — Pomoć za beneficije i državljanstvo', 'Ured u Oak Parku za pomoć oko socijalnih beneficija, državljanstva i hitne porodične podrške.', 'Nazovite radi termina; dokumenti nisu potrebni za upit.', '["Nazovite (248) 592-2319", "Zatražite termin u uredu Oak Park", "Ponesite dokumente za koje vam treba pomoć"]'::jsonb),
  ('jfs-oak-park-office', 'bn', 'JFS ওক পার্ক — দক্ষিণ ওকল্যান্ড নাগরিকত্ব ও সুবিধা সহায়তা', 'ওক পার্ক অফিস থেকে সরকারি সুবিধা, নাগরিকত্ব আবেদন ও জরুরি পারিবারিক সহায়তা।', 'কল করে সময় নিন; তথ্য জানতে পরিচয়পত্র লাগবে না।', '["(248) 592-2319 নম্বরে কল করুন", "ওক পার্ক অফিসে অ্যাপয়েন্টমেন্ট চান", "সাহায্য প্রয়োজন এমন কাগজপত্র সাথে আনুন"]'::jsonb),
  ('focus-hope-food-center', 'en', 'Focus: HOPE — Free Monthly Food Boxes & Delivery', 'Nutritious monthly pantry boxes for seniors 60+ and Metro Detroit households across Westside and Eastside centers.', 'Bring proof of age (for senior boxes) or call to ask about walk-in eligibility.', '["Call (313) 494-4600 or visit 1300 Oakman Blvd", "Enroll in the free monthly food box program", "Pick up at Oakman Blvd or ask about senior delivery"]'::jsonb),
  ('focus-hope-food-center', 'ar', 'فوكس هوب — صناديق غذائية شهرية مجانية وتوصيل', 'صناديق مواد غذائية مغذية مجانية شهرياً لكبار السن (60+) والعائلات في ديترويت.', 'أحضر ما يثبت العمر لبرامج كبار السن أو اتصل للاستفسار.', '["اتصل على 4600-494 (313) أو زر 1300 Oakman Blvd", "سجّل في برنامج السلة الغذائية الشهرية المجانية", "استلم الصندوق أو اسأل عن التوصيل لكبار السن"]'::jsonb),
  ('focus-hope-food-center', 'es', 'Focus: HOPE — Cajas Mensuales de Alimentos Gratis', 'Cajas mensuales nutritivas para adultos mayores (60+) y familias en Detroit.', 'Traiga prueba de edad para cajas de mayores o llame para requisitos.', '["Llame al (313) 494-4600 o visite 1300 Oakman Blvd", "Inscríbase gratis al programa mensual de alimentos", "Recoja su caja o consulte entrega para mayores"]'::jsonb),
  ('focus-hope-food-center', 'bs', 'Focus: HOPE — Besplatni mjesečni paketi hrane', 'Mjesečni paketi namirnica za starije osobe (60+) i domaćinstva u Detroitu.', 'Ponesite dokaz o godinama za program za seniore ili nazovite za uslove.', '["Nazovite (313) 494-4600 ili posjetite 1300 Oakman Blvd", "Prijavite se za besplatne mjesečne pakete", "Preuzmite hranu ili pitajte za dostavu seniorima"]'::jsonb),
  ('focus-hope-food-center', 'bn', 'ফোকাস: হোপ — বিনামূল্যে মাসিক খাদ্য বক্স ও ডেলিভারি', 'ডেট্রয়েটের ৬০+ প্রবীণ ও পরিবারের জন্য বিনামূল্যে পুষ্টিকর মাসিক খাদ্য বক্স।', 'প্রবীণদের বক্সের জন্য বয়সের প্রমাণ আনুন বা যোগ্যতা জানতে কল করুন।', '["(313) 494-4600 কল করুন বা 1300 Oakman Blvd এ যান", "মাসিক বিনামূল্যে খাদ্য প্রোগ্রামে নাম লেখান", "কেন্দ্র থেকে নিন বা প্রবীণ ডেলিভারি চান"]'::jsonb),
  ('capuchin-soup-kitchen-meldrum', 'en', 'Capuchin Soup Kitchen (Meldrum) — Free Daily Hot Meals', 'Welcoming hot breakfast and lunch served Mon–Sat with dignity, plus showers and peer support on Detroit''s east side.', 'Nothing required — walk straight in, no ID or sign-up.', '["Walk in to 1264 Meldrum St Mon–Sat", "Enjoy a free hot breakfast or lunch", "Ask staff for shower kits or emergency pantry referrals"]'::jsonb),
  ('capuchin-soup-kitchen-meldrum', 'ar', 'مطبخ كابوتشين (ميلدرم) — وجبات ساخنة مجانية يومياً', 'فطور وغداء ساخن مجاني من الإثنين للسبت بكرامة تامة مع مرافق استحمام ودعم اجتماعي.', 'لا يلزم أي شيء — تفضل بالدخول مباشرة دون هوية أو تسجيل.', '["توجه إلى 1264 Meldrum St من الإثنين إلى السبت", "تناول وجبة ساخنة مجانية", "اسأل الموظفين عن لوازم النظافة أو سلال الطعام"]'::jsonb),
  ('capuchin-soup-kitchen-meldrum', 'es', 'Capuchin Soup Kitchen (Meldrum) — Comidas Calientes Gratis', 'Desayuno y almuerzo caliente gratis de lunes a sábado con respeto, duchas y apoyo social.', 'No necesita nada — entre directamente sin identificación ni registro.', '["Acuda a 1264 Meldrum St de lunes a sábado", "Reciba desayuno o almuerzo caliente gratis", "Pregunte por duchas o despensa de emergencia"]'::jsonb),
  ('capuchin-soup-kitchen-meldrum', 'bs', 'Capuchin Soup Kitchen (Meldrum) — Besplatni topli obroci svaki dan', 'Besplatan topli doručak i ručak od ponedjeljka do subote, uz tuševe i podršku.', 'Ništa nije potrebno — uđite direktno bez dokumenata.', '["Dođite na 1264 Meldrum St (pon–sub)", "Uzmite besplatan topli obrok", "Pitajte osoblje za higijenske pakete ili hranu"]'::jsonb),
  ('capuchin-soup-kitchen-meldrum', 'bn', 'কাপুচিন স্যুপ কিচেন (মেলড্রাম) — প্রতিদিন বিনামূল্যে গরম খাবার', 'সোম–শনি সম্মানের সাথে বিনামূল্যে গরম সকালের নাস্তা ও দুপুরের খাবার এবং গোসলের সুবিধা।', 'কোনো কাগজ বা পরিচয়পত্র লাগবে না — সরাসরি প্রবেশ করুন।', '["সোম–শনি 1264 Meldrum St এ যান", "বিনামূল্যে গরম খাবার গ্রহণ করুন", "প্রয়োজনে প্যান্ট্রি বা গোসলের সহায়তার কথা বলুন"]'::jsonb),
  ('capuchin-services-center-pantry', 'en', 'Capuchin Services Center — Free Groceries, Winter Coats & Basics', 'Walk-in emergency food pantry plus free clothing, winter coats, and household goods for Metro Detroit families.', 'Bring reusable bags if you have them; no strict ID barrier for emergency food.', '["Visit 6333 Medbury St or call (313) 925-1370", "Check in at the food and clothing desk", "Select free groceries and seasonal clothing for your household"]'::jsonb),
  ('capuchin-services-center-pantry', 'ar', 'مركز خدمات كابوتشين — بقالة مجانية وملابس ومعاطف شتوية', 'مخزن طعام طارئ مع ملابس ومعاطف شتوية ومستلزمات منزلية مجانية للعائلات.', 'أحضر أكياساً إن توفرت؛ لا عوائق هوية للطعام الطارئ.', '["زر 6333 Medbury St أو اتصل على 1370-925 (313)", "سجّل في مكتب الطعام والملابس", "اختر مجاناً ما تحتاجه أسرتك من غذاء وملابس شتوية"]'::jsonb),
  ('capuchin-services-center-pantry', 'es', 'Capuchin Services Center — Despensa, Abrigos y Ropa Gratis', 'Alimentos de emergencia, ropa, abrigos de invierno y artículos básicos gratis para familias.', 'Traiga bolsas si puede; sin barreras estrictas de identificación para comida.', '["Visite 6333 Medbury St o llame al (313) 925-1370", "Regístrese en el mostrador de alimentos y ropa", "Elija comestibles y abrigos gratis para su familia"]'::jsonb),
  ('capuchin-services-center-pantry', 'bs', 'Capuchin Services Center — Besplatne namirnice i zimska odjeća', 'Hitna ostava sa hranom, besplatna odjeća, zimski kaputi i kućne potrepštine za porodice.', 'Ponesite kese ako imate; hrana je dostupna bez strogih dokumenata.', '["Posjetite 6333 Medbury St ili nazovite (313) 925-1370", "Javite se na pult za hranu i odjeću", "Izaberite besplatne namirnice i sezonsku odjeću"]'::jsonb),
  ('capuchin-services-center-pantry', 'bn', 'কাপুচিন সার্ভিসেস সেন্টার — বিনামূল্যে বাজার, শীতের কাপড় ও নিত্যপণ্য', 'পরিবারের জন্য জরুরি খাদ্য প্যান্ট্রি, বিনামূল্যে জামাকাপড়, শীতের জ্যাকেট এবং ঘরের প্রয়োজনীয় জিনিস।', 'থাকলে ব্যাগ আনুন; জরুরি খাবারের জন্য পরিচয়পত্রের বাধা নেই।', '["6333 Medbury St এ যান বা (313) 925-1370 কল করুন", "খাবার ও কাপড়ের ডেস্কে নাম বলুন", "পরিবারের জন্য বিনামূল্যে খাবার ও কাপড় নিন"]'::jsonb),
  ('capuchin-conner-meals', 'en', 'Capuchin Conner Center — Eastside Hot Meals & Social Work', 'Free hot meals served Mon–Sat on Detroit''s far east side, with on-site social workers and family programs.', 'Walk in with no ID, no cost, and no registration.', '["Walk in to 4390 Conner St Mon–Sat", "Get a hot meal immediately", "Ask for the on-site social worker if you need housing or ID help"]'::jsonb),
  ('capuchin-conner-meals', 'ar', 'مركز كابوتشين كونر — وجبات ساخنة ودعم اجتماعي شرق ديترويت', 'وجبات ساخنة مجانية من الإثنين إلى السبت في شرق ديترويت مع أخصائيين اجتماعيين في الموقع.', 'تفضل بالدخول دون هوية أو رسوم أو تسجيل.', '["اذهب إلى 4390 Conner St من الإثنين إلى السبت", "احصل على وجبة ساخنة فوراً", "اطلب التحدث مع الأخصائي الاجتماعي للمساعدة في السكن أو الأوراق"]'::jsonb),
  ('capuchin-conner-meals', 'es', 'Centro Capuchin Conner — Comidas Calientes y Trabajo Social', 'Comidas calientes gratis de lunes a sábado en el este de Detroit, con trabajadores sociales en el lugar.', 'Entre sin identificación, sin costo y sin registro.', '["Visite 4390 Conner St de lunes a sábado", "Reciba una comida caliente de inmediato", "Pida hablar con trabajo social si necesita vivienda o ayuda"]'::jsonb),
  ('capuchin-conner-meals', 'bs', 'Capuchin Conner Centar — Topli obroci i socijalna podrška', 'Besplatni topli obroci od ponedjeljka do subote na istočnoj strani Detroita uz socijalne radnike.', 'Uđite bez dokumenata, besplatno i bez prijave.', '["Dođite na 4390 Conner St (pon–sub)", "Dobijte topao obrok odmah", "Razgovarajte sa socijalnim radnikom na licu mjesta"]'::jsonb),
  ('capuchin-conner-meals', 'bn', 'কাপুচিন কনার সেন্টার — পূর্ব ডেট্রয়েটে গরম খাবার ও সমাজসেবা', 'সোম–শনি পূর্ব ডেট্রয়েটে বিনামূল্যে গরম খাবার এবং সাইটে থাকা সমাজকর্মীদের সহায়তা।', 'কোনো পরিচয়পত্র, ফি বা নিবন্ধন ছাড়াই প্রবেশ করুন।', '["সোম–শনি 4390 Conner St এ যান", "তাৎক্ষণিক গরম খাবার নিন", "আবাসন বা অন্যান্য সহায়তার জন্য সমাজকর্মীর সাথে কথা বলুন"]'::jsonb),
  ('macomb-food-program', 'en', 'Macomb Food Program — 60+ Free Macomb County Food Pantries', 'Countywide network connecting Warren, Sterling Heights, Clinton Twp, and Mt. Clemens residents to nearest open pantries.', 'No strict ID barrier for emergency food referrals — just share your ZIP code.', '["Call (586) 469-6004 or visit macombfoodprogram.org", "Share your Macomb city or ZIP code", "Get the address and hours of the nearest open pantry today"]'::jsonb),
  ('macomb-food-program', 'ar', 'برنامج طعام ماكومب — أكثر من 60 مخزناً غذائياً مجانياً', 'شبكة مقاطعة ماكومب التي تربط سكان وارن وستيرلنغ هايتس وكلينتون تاونشيب بأقرب مخزن طعام مفتوح.', 'يكفي ذكر الرمز البريدي الخاص بك لتوجيهك لأقرب موقع مجاني.', '["اتصل على 6004-469 (586) أو افتح macombfoodprogram.org", "اذكر مدينتك أو الرمز البريدي في ماكومب", "احصل على عنوان وساعات أقرب نقطة توزيع مفتوحة اليوم"]'::jsonb),
  ('macomb-food-program', 'es', 'Macomb Food Program — Más de 60 Despensas Gratis en Macomb', 'Red del condado de Macomb que conecta a residentes de Warren, Sterling Heights y Clinton Twp con la despensa más cercana.', 'Solo indique su código postal para encontrar la despensa abierta.', '["Llame al (586) 469-6004 o visite macombfoodprogram.org", "Indique su ciudad o código postal en Macomb", "Reciba la dirección y horario de la despensa abierta hoy"]'::jsonb),
  ('macomb-food-program', 'bs', 'Macomb Food Program — Više od 60 besplatnih ostava u Macombu', 'Mreža okruga Macomb za Warren, Sterling Heights i Clinton Twp koja vas povezuje sa najbližom otvorenom ostavom.', 'Dovoljno je navesti poštanski broj.', '["Nazovite (586) 469-6004 ili otvorite macombfoodprogram.org", "Navedite grad ili poštanski broj u Macombu", "Dobijte adresu i radno vrijeme najbližeg punkta danas"]'::jsonb),
  ('macomb-food-program', 'bn', 'ম্যাকম্ব ফুড প্রোগ্রাম — ম্যাকম্ব কাউন্টির ৬০+ বিনামূল্যে খাদ্য প্যান্ট্রি', 'ওয়ারেন, স্টার্লিং হাইটস ও ক্লিনটন টাউনশিপের বাসিন্দাদের নিকটতম খোলা খাদ্য প্যান্ট্রির সাথে যুক্ত করে।', 'শুধু আপনার জিপ কোড বললেই নিকটতম কেন্দ্র জানতে পারবেন।', '["(586) 469-6004 কল করুন বা macombfoodprogram.org দেখুন", "আপনার শহর বা জিপ কোড জানান", "আজ খোলা থাকা নিকটতম প্যান্ট্রির ঠিকানা নিন"]'::jsonb),
  ('lighthouse-oakland-food', 'en', 'Lighthouse Pontiac — Free Groceries, Emergency Shelter & Aid', 'Oakland County''s primary safety-net hub offering drive-up emergency groceries, home food delivery, and family housing help.', 'Call or walk in; emergency food boxes available with zero cost.', '["Call (248) 920-6000 or visit 46156 Woodward Ave in Pontiac", "Ask for emergency pantry pickup or delivery", "Ask a case manager about rent or utility help if needed"]'::jsonb),
  ('lighthouse-oakland-food', 'ar', 'لايتهاوس بونتياك — سلال غذائية مجانية ودعم سكني في أوكلاند', 'المركز الرئيسي في مقاطعة أوكلاند لتوزيع الطعام الطارئ والتوصيل للمنازل ومساعدة الأسر في السكن.', 'اتصل أو احضر مباشرة؛ الصناديق الغذائية مجانية بالكامل.', '["اتصل على 6000-920 (248) أو زر 46156 Woodward Ave", "اطلب استلام طعام طارئ أو خدمة التوصيل", "اسأل عن مساعدة الإيجار أو الفواتير إن احتجت"]'::jsonb),
  ('lighthouse-oakland-food', 'es', 'Lighthouse Pontiac — Despensa Gratis y Apoyo de Vivienda en Oakland', 'Centro principal del condado de Oakland con despensa de emergencia, entrega a domicilio y ayuda de vivienda.', 'Llame o acuda; alimentos de emergencia sin costo.', '["Llame al (248) 920-6000 o visite 46156 Woodward Ave", "Solicite despensa de emergencia o entrega", "Consulte apoyo de renta o servicios si lo necesita"]'::jsonb),
  ('lighthouse-oakland-food', 'bs', 'Lighthouse Pontiac — Besplatna hrana i stambena podrška (Oakland)', 'Glavni centar u okrugu Oakland za hitne pakete hrane, dostavu i pomoć porodicama za stanovanje.', 'Nazovite ili dođite lično; paketi hrane su potpuno besplatni.', '["Nazovite (248) 920-6000 ili posjetite 46156 Woodward Ave", "Zatražite preuzimanje ili dostavu paketa hrane", "Pitajte za pomoć oko stanarine ili računa"]'::jsonb),
  ('lighthouse-oakland-food', 'bn', 'লাইটহাউস পন্টিয়াক — বিনামূল্যে খাবার ও আবাসন সহায়তা (ওকল্যান্ড)', 'ওকল্যান্ড কাউন্টির প্রধান কেন্দ্র যেখানে জরুরি খাদ্য, হোম ডেলিভারি এবং পারিবারিক আবাসন সহায়তা মেলে।', 'কল করুন বা সরাসরি যান; জরুরি খাবার সম্পূর্ণ বিনামূল্যে।', '["(248) 920-6000 কল করুন বা 46156 Woodward Ave এ যান", "জরুরি প্যান্ট্রি পিকআপ বা ডেলিভারি চান", "প্রয়োজনে ভাড়া বা বিল সহায়তার কথা বলুন"]'::jsonb),
  ('pope-francis-day-center', 'en', 'Pope Francis Day Center — Meals, Showers, Laundry & Clinics', 'Warm, welcoming downtown day center offering hot meals, hot showers, laundry, mail access, and free medical/legal clinics.', 'No ID needed — walk straight in during morning hours.', '["Walk in to 438 Saint Antoine St (Mon–Sat 7–11 AM)", "Get hot breakfast, a shower, or laundry service", "Ask a navigator for ID replacement or housing placement"]'::jsonb),
  ('pope-francis-day-center', 'ar', 'مركز البابا فرنسيس النهاري — وجبات، استحمام، غسيل وتدفئة', 'مركز نهاري دافئ وسط ديترويت يوفر وجبات ساخنة، حمامات، غسيل ملابس، وعيادات طبية وقانونية مجانية.', 'لا يلزم تقديم هوية — ادخل مباشرة في ساعات الصباح.', '["تفضل إلى 438 Saint Antoine St (الإثنين–السبت 7–11 صباحاً)", "احصل على وجبة ساخنة أو استحمام أو غسيل ملابس", "اسأل المرشد عن استخراج الهوية أو السكن"]'::jsonb),
  ('pope-francis-day-center', 'es', 'Pope Francis Day Center — Comidas, Duchas, Lavandería y Calor', 'Centro diurno en el centro de Detroit con desayuno caliente, duchas, lavandería y clínicas gratuitas.', 'No necesita identificación — entre directamente por la mañana.', '["Acuda a 438 Saint Antoine St (lun–sáb 7–11 AM)", "Reciba comida caliente, ducha o lavandería", "Pida ayuda para trámites de vivienda o identificación"]'::jsonb),
  ('pope-francis-day-center', 'bs', 'Pope Francis Dnevni Centar — Obroci, tuševi, vešeraj i toplina', 'Topli dnevni centar u centru Detroita sa toplim obrocima, tuševima, pranjem veša i besplatnim klinikama.', 'Lična karta nije potrebna — uđite u jutarnjim satima.', '["Dođite na 438 Saint Antoine St (pon–sub 7–11h)", "Koristite topao obrok, tuš ili vešeraj", "Tražite pomoć za smještaj ili dokumente"]'::jsonb),
  ('pope-francis-day-center', 'bn', 'পোপ ফ্রান্সিস ডে সেন্টার — খাবার, গোসল, লন্ড্রি ও উষ্ণ আশ্রয়', 'ডাউনটাউন ডেট্রয়েটে সকালের উষ্ণ আশ্রয়, গরম খাবার, গোসল, কাপড় ধোয়া এবং বিনামূল্যে ক্লিনিক।', 'পরিচয়পত্র লাগবে না — সকালের সময়ে সরাসরি প্রবেশ করুন।', '["সোম–শনি সকাল ৭–১১টায় 438 Saint Antoine St এ যান", "গরম খাবার, গোসল বা লন্ড্রি সেবা নিন", "আবাসন বা আইডি সহায়তার জন্য নেভিগেটরের সাথে কথা বলুন"]'::jsonb),
  ('pope-francis-bridge-housing', 'en', 'Pope Francis Bridge Housing — Transitional Rooms & Cold-Weather Care', 'Private transitional rooms, on-site health care, and permanent housing navigation for unhoused Detroit adults.', 'No ID required for initial outreach screening.', '["Call (313) 964-2823 or connect via CAM Detroit (313-305-0311)", "Ask about Bridge Housing Campus eligibility", "Work with case managers toward permanent housing"]'::jsonb),
  ('pope-francis-bridge-housing', 'ar', 'سكن بريدج (البابا فرنسيس) — غرف انتقالية ورعاية شتوية', 'غرف انتقالية خاصة ورعاية صحية وتوجيه للسكن الدائم للبالغين بلا مأوى في ديترويت.', 'لا يُشترط وجود هوية للتقييم الأولي.', '["اتصل على 2823-964 (313) أو عبر CAM ديترويت", "اسأل عن أهلية السكن الانتقالي", "تعاون مع الأخصائي للانتقال لسكن دائم"]'::jsonb),
  ('pope-francis-bridge-housing', 'es', 'Pope Francis Bridge Housing — Habitaciones de Transición', 'Habitaciones privadas de transición, salud y camino a vivienda permanente para adultos en Detroit.', 'No se exige identificación para la evaluación inicial.', '["Llame al (313) 964-2823 o mediante CAM Detroit", "Consulte disponibilidad en Bridge Housing Campus", "Reciba acompañamiento hacia vivienda permanente"]'::jsonb),
  ('pope-francis-bridge-housing', 'bs', 'Pope Francis Bridge Housing — Prijelazni smještaj i zdravstvena briga', 'Privatne prijelazne sobe, zdravstvena podrška i put ka trajnom stanovanju u Detroitu.', 'Dokumenti nisu potrebni za prvi razgovor.', '["Nazovite (313) 964-2823 ili CAM Detroit", "Pitajte za Bridge Housing Campus", "Radite sa koordinatorom na trajnom smještaju"]'::jsonb),
  ('pope-francis-bridge-housing', 'bn', 'পোপ ফ্রান্সিস ব্রিজ হাউজিং — অস্থায়ী কক্ষ ও শীতকালীন সহায়তা', 'ডেট্রয়েটের গৃহহীন প্রাপ্তবয়স্কদের জন্য ব্যক্তিগত অস্থায়ী কক্ষ, স্বাস্থ্যসেবা এবং স্থায়ী আবাসনের পথ।', 'প্রাথমিক স্ক্রিনিংয়ে পরিচয়পত্র লাগবে না।', '["(313) 964-2823 বা CAM ডেট্রয়েটে কল করুন", "ব্রিজ হাউজিং ক্যাম্পাসের যোগ্যতা জানুন", "স্থায়ী আবাসনের জন্য কেস ম্যানেজারের সাথে কাজ করুন"]'::jsonb),
  ('cots-detroit-family-shelter', 'en', 'COTS Detroit — Emergency Family Shelter & Long-Term Housing', 'Safe emergency shelter designed for parents with children, plus child care, career coaching, and permanent housing.', 'No ID required for emergency family intake (start with CAM at 313-305-0311 or call COTS).', '["Call CAM (313) 305-0311 for same-day family placement or COTS at (313) 831-3777", "Share how many children are with you", "Access safe family rooms and housing coaching"]'::jsonb),
  ('cots-detroit-family-shelter', 'ar', 'كوتس ديترويت — مأوى طارئ للعائلات والأطفال', 'مأوى آمن مخصص للأهل مع الأطفال بالإضافة إلى رعاية الأطفال والتدريب المهني والسكن الدائم.', 'لا يلزم هوية لطلب مأوى عائلي طارئ.', '["اتصل بـ CAM على 0311-305 (313) أو COTS على 3777-831 (313)", "اذكر عدد الأطفال معك", "احصل على غرفة عائلية آمنة ودعم سكني"]'::jsonb),
  ('cots-detroit-family-shelter', 'es', 'COTS Detroit — Refugio de Emergencia para Familias con Niños', 'Refugio seguro para padres con hijos, cuidado infantil, apoyo laboral y vivienda permanente.', 'No requiere identificación para ingreso familiar de emergencia.', '["Llame a CAM (313) 305-0311 o a COTS al (313) 831-3777", "Indique cuántos niños vienen con usted", "Acceda a habitaciones familiares seguras"]'::jsonb),
  ('cots-detroit-family-shelter', 'bs', 'COTS Detroit — Hitno sklonište za porodice sa djecom', 'Sigurno sklonište za roditelje sa djecom, briga o djeci, podrška za posao i trajno stanovanje.', 'Dokumenti nisu potrebni za hitni prijem porodice.', '["Nazovite CAM (313) 305-0311 ili COTS (313) 831-3777", "Recite koliko djece je sa vama", "Dobijte siguran porodični smještaj"]'::jsonb),
  ('cots-detroit-family-shelter', 'bn', 'COTS ডেট্রয়েট — শিশুসহ পরিবারের জরুরি আশ্রয় ও স্থায়ী আবাসন', 'শিশুসহ বাবা-মায়ের জন্য নিরাপদ জরুরি আশ্রয়, চাইল্ড কেয়ার এবং স্থায়ী আবাসন সহায়তা।', 'জরুরি পারিবারিক আশ্রয়ে পরিচয়পত্র লাগবে না।', '["CAM (313) 305-0311 বা COTS (313) 831-3777 এ কল করুন", "সাথে কতজন শিশু আছে তা জানান", "নিরাপদ পারিবারিক কক্ষ ও সহায়তা নিন"]'::jsonb),
  ('mcrest-macomb-shelter', 'en', 'MCREST — Macomb County Emergency Shelter & Resource Center', 'Macomb County''s main entry point for homeless women, children, and men: overnight shelter, meals, showers, and housing casework.', 'Walk in or call with no ID required for crisis shelter assessment.', '["Call (586) 415-5101 or visit 215 S Main St in Mount Clemens", "Complete a quick shelter intake", "Receive safe Macomb overnight shelter and meals"]'::jsonb),
  ('mcrest-macomb-shelter', 'ar', 'مكريست — المأوى الطارئ الرئيسي في مقاطعة ماكومب', 'نقطة الدخول الرئيسية في مقاطعة ماكومب للمأوى الليلي والوجبات والاستحمام ودعم السكن للأفراد والعائلات.', 'لا يلزم هوية للتقييم الطارئ للمأوى.', '["اتصل على 5101-415 (586) أو زر 215 S Main St في ماونت كليمنس", "أكمل استبيان الاستقبال السريع", "احصل على مأوى آمن ووجبات في ماكومب"]'::jsonb),
  ('mcrest-macomb-shelter', 'es', 'MCREST — Refugio de Emergencia del Condado de Macomb', 'Punto principal en Macomb para refugio nocturno, comidas, duchas y apoyo de vivienda para familias e individuos.', 'No requiere identificación para evaluación de crisis.', '["Llame al (586) 415-5101 o visite 215 S Main St en Mount Clemens", "Complete una breve entrevista de ingreso", "Reciba refugio seguro y comidas en Macomb"]'::jsonb),
  ('mcrest-macomb-shelter', 'bs', 'MCREST — Hitno sklonište za okrug Macomb', 'Glavni centar u okrugu Macomb za noćno sklonište, obroke, tuševe i pomoć za stanovanje.', 'Dokumenti nisu obavezni za hitnu procjenu skloništa.', '["Nazovite (586) 415-5101 ili posjetite 215 S Main St, Mount Clemens", "Obavite kratak prijemni razgovor", "Dobijte sigurno sklonište i obroke u Macombu"]'::jsonb),
  ('mcrest-macomb-shelter', 'bn', 'MCREST — ম্যাকম্ব কাউন্টি জরুরি আশ্রয় ও সহায়তা কেন্দ্র', 'ম্যাকম্ব কাউন্টিতে নারী, শিশু ও পুরুষদের রাতের আশ্রয়, খাবার, গোসল এবং আবাসন সহায়তার মূল কেন্দ্র।', 'জরুরি আশ্রয়ের মূল্যায়নে পরিচয়পত্র লাগবে না।', '["(586) 415-5101 কল করুন বা 215 S Main St, Mount Clemens এ যান", "সংক্ষিপ্ত ইনটেক সম্পন্ন করুন", "ম্যাকম্বে নিরাপদ আশ্রয় ও খাবার নিন"]'::jsonb),
  ('hope-shelters-pontiac', 'en', 'HOPE Shelters Pontiac — Low-Barrier Walk-In Adult Shelter', 'Oakland County''s low-barrier walk-in emergency shelter for adults plus a medical recuperative center after hospital discharge.', 'Walk in with no ID, no referral, and no sobriety barrier.', '["Call (248) 499-7345 or walk in to 249 Baldwin Ave, Pontiac", "Check bed availability for tonight", "Ask about the Recuperative Shelter (248-499-6437) if healing after hospital care"]'::jsonb),
  ('hope-shelters-pontiac', 'ar', 'مأوى الأمل (HOPE) بونتياك — مأوى طارئ مباشر للبالغين في أوكلاند', 'مأوى طارئ مباشر ومنخفض العوائق للبالغين في مقاطعة أوكلاند بالإضافة إلى مأوى نقاهة طبية بعد الخروج من المستشفى.', 'حضور مباشر دون هوية أو إحالة مسبقة.', '["اتصل على 7345-499 (248) أو توجه إلى 249 Baldwin Ave", "تحقق من توفر سرير لهذه الليلة", "اسأل عن مأوى النقاهة الطبية إن كنت خارجاً من المستشفى"]'::jsonb),
  ('hope-shelters-pontiac', 'es', 'HOPE Shelters Pontiac — Refugio de Emergencia de Bajo Requisito', 'Refugio nocturno sin barreras para adultos en el condado de Oakland y camas de recuperación médica tras hospitalización.', 'Entre sin identificación ni referencia previa.', '["Llame al (248) 499-7345 o acuda a 249 Baldwin Ave, Pontiac", "Consulte camas disponibles para esta noche", "Pregunte por refugio de recuperación médica si salió del hospital"]'::jsonb),
  ('hope-shelters-pontiac', 'bs', 'HOPE Shelters Pontiac — Hitno sklonište za odrasle bez prepreka', 'Hitno noćno sklonište u okrugu Oakland bez strogih uslova, plus medicinski oporavak nakon bolnice.', 'Možete doći direktno bez lične karte i uputnice.', '["Nazovite (248) 499-7345 ili dođite na 249 Baldwin Ave, Pontiac", "Provjerite slobodna mjesta za večeras", "Pitajte za medicinsko sklonište nakon bolnice"]'::jsonb),
  ('hope-shelters-pontiac', 'bn', 'হোপ শেল্টার্স পন্টিয়াক — সরাসরি প্রবেশযোগ্য প্রাপ্তবয়স্ক আশ্রয়কেন্দ্র', 'ওকল্যান্ড কাউন্টিতে প্রাপ্তবয়স্কদের জন্য সহজ-প্রবেশ জরুরি আশ্রয় এবং হাসপাতাল-পরবর্তী চিকিৎসার বিশ্রাম কেন্দ্র।', 'পরিচয়পত্র বা রেফারেল ছাড়াই সরাসরি যেতে পারেন।', '["(248) 499-7345 কল করুন বা 249 Baldwin Ave, Pontiac এ যান", "আজ রাতের বেড খালি আছে কিনা জানুন", "হাসপাতাল থেকে ছাড়া পেলে রিকুপারেটিভ শেল্টারের কথা বলুন"]'::jsonb),
  ('haven-oakland-dv-shelter', 'en', 'HAVEN — 24/7 Domestic Violence & Sexual Assault Safe Shelter', 'Confidential emergency shelter, safety planning, PPO legal advocates, and counseling for survivors and children in Oakland County.', 'No ID, money, or police report required. Call 24/7.', '["Call the 24/7 line at (248) 334-1274 (or 877-922-1274)", "Ask for an interpreter if needed — free and confidential", "Get immediate safe shelter placement or legal protection help"]'::jsonb),
  ('haven-oakland-dv-shelter', 'ar', 'هايفن (HAVEN) — خط طوارئ ومأوى سري 24/7 لضحايا العنف الأسري (أوكلاند)', 'مأوى طارئ سري، تخطيط للسلامة، محامون لأوامر الحماية ودعم نفسي للناجين والأطفال في مقاطعة أوكلاند.', 'لا يُشترط هوية أو مال أو بلاغ شرطة. الخط متاح 24/7.', '["اتصل على مدار الساعة 1274-334 (248)", "اطلب مترجماً فورياً مجانياً وسرياً", "احصل فوراً على مأوى آمن أو مساعدة قانونية"]'::jsonb),
  ('haven-oakland-dv-shelter', 'es', 'HAVEN — Refugio Seguro 24/7 para Violencia Doméstica (Oakland)', 'Refugio confidencial, plan de seguridad, defensa legal y consejería gratis para sobrevivientes y niños en Oakland.', 'No requiere identificación, dinero ni reporte policial.', '["Llame 24/7 al (248) 334-1274", "Pida intérprete gratis y confidencial", "Reciba refugio seguro inmediato o apoyo legal"]'::jsonb),
  ('haven-oakland-dv-shelter', 'bs', 'HAVEN — 24/7 sigurna kuća za žrtve porodičnog nasilja (Oakland)', 'Povjerljivo hitno sklonište, plan sigurnosti, pravna pomoć i savjetovanje za žrtve i djecu u okrugu Oakland.', 'Dokumenti, novac i policijski zapisnik nisu potrebni.', '["Nazovite 24/7 na (248) 334-1274", "Zatražite besplatnog prevodioca", "Dobijte odmah siguran smještaj ili pravnu zaštitu"]'::jsonb),
  ('haven-oakland-dv-shelter', 'bn', 'হ্যাভেন (HAVEN) — ২৪/৭ পারিবারিক সহিংসতা নিরাপদ আশ্রয় (ওকল্যান্ড)', 'ওকল্যান্ড কাউন্টিতে নির্যাতনের শিকার ব্যক্তি ও শিশুদের জন্য গোপনীয় আশ্রয়, নিরাপত্তা পরিকল্পনা ও আইনি সহায়তা।', 'পরিচয়পত্র, টাকা বা পুলিশ রিপোর্ট লাগবে না। ২৪/৭ কল করুন।', '["২৪/৭ কল করুন: (248) 334-1274", "প্রয়োজনে বিনামূল্যে বাংলা দোভাষী চান", "তাৎক্ষণিক নিরাপদ আশ্রয় ও আইনি সুরক্ষা নিন"]'::jsonb),
  ('turning-point-macomb-dv', 'en', 'Turning Point Macomb — 24/7 Domestic & Sexual Violence Help', 'Confidential safe shelter, 24/7 crisis support, forensic nurse exams, and free PPO legal advocacy in Macomb County.', 'No ID or insurance required — completely free and confidential.', '["Call the 24/7 Macomb helpline at (586) 463-6990", "Share if you need safe shelter tonight", "Connect to a confidential advocate and free interpreter"]'::jsonb),
  ('turning-point-macomb-dv', 'ar', 'تيرنينغ بوينت ماكومب — مأوى ومساعدة 24/7 للعنف الأسري', 'مأوى سري آمن ودعم أزمات 24/7 ومساعدة قانونية مجانية لأوامر الحماية في مقاطعة ماكومب.', 'لا يلزم هوية أو تأمين — مجاني وسري تماماً.', '["اتصل على خط ماكومب 24/7: 6990-463 (586)", "أخبرهم إن كنت بحاجة لمكان آمن الليلة", "تحدث مع مرشد سري ومترجم مجاني"]'::jsonb),
  ('turning-point-macomb-dv', 'es', 'Turning Point Macomb — Refugio y Ayuda 24/7 (Violencia Doméstica)', 'Refugio confidencial, línea de crisis 24/7 y defensa legal gratuita en el condado de Macomb.', 'No requiere identificación ni seguro — gratis y confidencial.', '["Llame 24/7 al (586) 463-6990", "Indique si necesita un lugar seguro esta noche", "Reciba apoyo confidencial con intérprete gratis"]'::jsonb),
  ('turning-point-macomb-dv', 'bs', 'Turning Point Macomb — 24/7 sigurna kuća i krizna linija', 'Povjerljivo sklonište, 24/7 podrška i besplatna pravna zaštita u okrugu Macomb.', 'Lična karta i osiguranje nisu potrebni — potpuno povjerljivo.', '["Nazovite 24/7 liniju (586) 463-6990", "Recite ako vam treba sigurno mjesto večeras", "Povežite se sa savjetnikom i besplatnim prevodiocem"]'::jsonb),
  ('turning-point-macomb-dv', 'bn', 'টার্নিং পয়েন্ট ম্যাকম্ব — ২৪/৭ পারিবারিক সহিংসতা নিরাপদ আশ্রয়', 'ম্যাকম্ব কাউন্টিতে গোপনীয় নিরাপদ আশ্রয়, ২৪/৭ ক্রাইসিস সাপোর্ট এবং বিনামূল্যে আইনি সহায়তা।', 'পরিচয়পত্র বা বীমা লাগবে না — সম্পূর্ণ বিনামূল্যে ও গোপনীয়।', '["২৪/৭ কল করুন: (586) 463-6990", "আজ রাতে নিরাপদ আশ্রয় লাগলে তা জানান", "গোপনীয় পরামর্শদাতা ও দোভাষীর সাথে যুক্ত হন"]'::jsonb),
  ('first-step-wayne-dv', 'en', 'First Step — Wayne County 24/7 Domestic Violence Shelter & Aid', 'Confidential emergency shelter, Arabic/Spanish/Bengali interpretation, legal advocacy, and counseling across Wayne County.', 'No ID, money, or immigration status needed. Call 24/7.', '["Call 24/7 at (734) 722-6800", "Ask for an advocate in your language", "Get confidential emergency shelter or safety planning"]'::jsonb),
  ('first-step-wayne-dv', 'ar', 'فيرست ستيب — مأوى ودعم 24/7 للعنف الأسري في مقاطعة واين وديربورن', 'مأوى طارئ سري وترجمة بالعربية ودعم قانوني ونفسي للناجين في مقاطعة واين وديربورن.', 'لا يلزم هوية أو وضع إقامة محدد. الخط يعمل 24/7.', '["اتصل على مدار الساعة 6800-722 (734)", "اطلب مرشداً يتحدث العربية", "احصل فوراً على خطة أمان أو مأوى سري"]'::jsonb),
  ('first-step-wayne-dv', 'es', 'First Step — Refugio 24/7 de Violencia Doméstica en Condado Wayne', 'Refugio confidencial, intérpretes, apoyo legal y consejería gratuita en todo el condado de Wayne.', 'No necesita identificación ni estatus migratorio.', '["Llame 24/7 al (734) 722-6800", "Pida apoyo confidencial en español", "Reciba refugio seguro o plan de seguridad"]'::jsonb),
  ('first-step-wayne-dv', 'bs', 'First Step — 24/7 sigurna kuća u okrugu Wayne', 'Povjerljivo hitno sklonište, besplatni prevodioci, pravna zaštita i savjetovanje za cijeli okrug Wayne.', 'Lična karta i imigracioni status nisu potrebni.', '["Nazovite 24/7 na (734) 722-6800", "Tražite savjetnika na svom jeziku", "Dobijte povjerljivo sklonište ili plan sigurnosti"]'::jsonb),
  ('first-step-wayne-dv', 'bn', 'ফার্স্ট স্টেপ — ওয়েন কাউন্টি ২৪/৭ পারিবারিক সহিংসতা আশ্রয়', 'ওয়েন কাউন্টিতে গোপনীয় জরুরি আশ্রয়, বাংলা দোভাষী, আইনি সহায়তা এবং কাউন্সেলিং।', 'পরিচয়পত্র বা ইমিগ্রেশন স্ট্যাটাস লাগবে না। ২৪/৭ কল করুন।', '["২৪/৭ কল করুন: (734) 722-6800", "আপনার ভাষায় সহায়তাকারী চান", "গোপনীয় আশ্রয় বা নিরাপত্তা পরিকল্পনা নিন"]'::jsonb),
  ('thaw-utility-shutoff-fund', 'en', 'THAW — Emergency Gas, Heat & Electric Shutoff Prevention', 'Pays past-due DTE/Consumers Energy utility bills to stop winter heat or power shutoffs across Michigan.', 'Have your utility shutoff notice or account number handy when calling.', '["Call (800) 866-8429 or apply online at thawfund.org", "Share your past-due or shutoff notice", "Get emergency payment applied directly to your utility bill"]'::jsonb),
  ('thaw-utility-shutoff-fund', 'ar', 'صندوق ثو (THAW) — منع قطع الغاز والتدفئة والكهرباء', 'يساعد في سداد فواتير DTE والغاز والكهرباء المتأخرة لمنع القطع في الشتاء.', 'جهّز إشعار القطع أو رقم حساب الكهرباء/الغاز عند الاتصال.', '["اتصل على 8429-866 (800) أو قدّم عبر thawfund.org", "أرسل إشعار التأخر أو القطع", "احصل على مساعدة مباشرة لفاتورة التدفئة أو الكهرباء"]'::jsonb),
  ('thaw-utility-shutoff-fund', 'es', 'THAW — Ayuda de Emergencia Contra Corte de Luz y Calefacción', 'Paga facturas atrasadas de DTE/gas/electricidad para evitar cortes de energía en invierno.', 'Tenga a mano su aviso de corte o número de cuenta de servicio.', '["Llame al (800) 866-8429 o solicite en thawfund.org", "Presente su aviso de corte", "Reciba apoyo directo para evitar la suspensión"]'::jsonb),
  ('thaw-utility-shutoff-fund', 'bs', 'THAW — Hitna pomoć za račune za grijanje i struju', 'Plaća zaostale račune za plin i struju (DTE) kako bi spriječio isključenje tokom zime.', 'Pripremite opomenu pred isključenje ili broj računa.', '["Nazovite (800) 866-8429 ili aplicirajte na thawfund.org", "Priložite opomenu za isključenje", "Dobijte direktnu uplatu za račun za grijanje ili struju"]'::jsonb),
  ('thaw-utility-shutoff-fund', 'bn', 'THAW — জরুরি গ্যাস, হিট ও বিদ্যুৎ সংযোগ বিচ্ছিন্ন প্রতিরোধ', 'শীতকালে হিটিং বা বিদ্যুৎ বিচ্ছিন্ন হওয়া ঠেকাতে বকেয়া বিল পরিশোধে জরুরি সহায়তা।', 'কল করার সময় বকেয়া বিল বা সংযোগ বিচ্ছিন্নের নোটিশ কাছে রাখুন।', '["(800) 866-8429 কল করুন বা thawfund.org এ আবেদন করুন", "আপনার শাটঅফ নোটিশ দেখান", "সরাসরি ইউটিলিটি বিলে জরুরি সহায়তা নিন"]'::jsonb),
  ('wayne-metro-caa', 'en', 'Wayne Metro — Water Bills, Rent Relief & Property Tax Help', 'Wayne County''s official Community Action hub for water affordability (WRAP), emergency rent, heating, and Head Start.', 'Have your utility bill, lease, or county notice ready if available.', '["Call (313) 873-6000 or visit waynemetro.org", "Ask for the Wayne Metro Connect Center", "Apply for water bill relief, rent aid, or winterization"]'::jsonb),
  ('wayne-metro-caa', 'ar', 'واين مترو — مساعدة فواتير المياه والإيجار وضرائب السكن', 'الوكالة الرسمية لمقاطعة واين لتخفيض فواتير المياه (WRAP) ومساعدة الإيجار الطارئة والتدفئة.', 'جهّز فاتورة المياه أو عقد الإيجار إن وُجد.', '["اتصل على 6000-873 (313) أو زر waynemetro.org", "اطلب مركز تواصل واين مترو", "قدّم على تخفيض فاتورة المياه أو مساعدة الإيجار"]'::jsonb),
  ('wayne-metro-caa', 'es', 'Wayne Metro — Ayuda de Agua, Renta e Impuestos (Condado Wayne)', 'Agencia oficial de acción comunitaria de Wayne para agua (WRAP), renta de emergencia, calefacción y Head Start.', 'Tenga a mano su recibo de agua o contrato si lo tiene.', '["Llame al (313) 873-6000 o visite waynemetro.org", "Pida el Centro de Conexión Wayne Metro", "Solicite alivio de agua, renta o calefacción"]'::jsonb),
  ('wayne-metro-caa', 'bs', 'Wayne Metro — Pomoć za račune za vodu, stanarinu i porez', 'Zvanična agencija okruga Wayne za pomoć oko računa za vodu (WRAP), hitne stanarine i grijanja.', 'Pripremite račun ili ugovor o zakupu ako ga imate.', '["Nazovite (313) 873-6000 ili posjetite waynemetro.org", "Tražite Wayne Metro Connect Center", "Aplicirajte za pomoć oko vode, stanarine ili grijanja"]'::jsonb),
  ('wayne-metro-caa', 'bn', 'ওয়েন মেট্রো — পানি বিল, বাড়ি ভাড়া ও জরুরি সহায়তা', 'ওয়েন কাউন্টির সরকারি কমিউনিটি অ্যাকশন কেন্দ্র: পানির বিল ছাড় (WRAP), জরুরি ভাড়া ও হিটিং সহায়তা।', 'সম্ভব হলে ইউটিলিটি বিল বা বাসার চুক্তিপত্র কাছে রাখুন।', '["(313) 873-6000 কল করুন বা waynemetro.org দেখুন", "Wayne Metro Connect Center এ যোগাযোগ করুন", "পানির বিল, ভাড়া বা হিটিং সহায়তার আবেদন করুন"]'::jsonb),
  ('olhsa-oakland-housing-aid', 'en', 'OLHSA Oakland — Emergency Rent, Utility & Weatherization Help', 'Oakland County''s official Community Action agency for eviction prevention, water/energy bills, and free preschool.', 'Call with your Oakland County address and any shutoff or eviction notice.', '["Call (248) 209-2600 or visit olhsa.org", "Select emergency utility or housing assistance", "Complete intake with an Oakland County coordinator"]'::jsonb),
  ('olhsa-oakland-housing-aid', 'ar', 'أولسا (OLHSA) أوكلاند — مساعدة الإيجار والفواتير ومنع الإخلاء', 'الوكالة الرسمية لمقاطعة أوكلاند لمنع الإخلاء وسداد فواتير المياه والكهرباء والتدفئة.', 'اذكر عنوانك في أوكلاند وجهّز أي إشعار قطع أو إخلاء.', '["اتصل على 2600-209 (248) أو زر olhsa.org", "اختر مساعدة السكن أو الفواتير الطارئة", "أكمل الطلب مع منسق مقاطعة أوكلاند"]'::jsonb),
  ('olhsa-oakland-housing-aid', 'es', 'OLHSA Oakland — Ayuda de Renta, Servicios y Prevención de Desalojo', 'Agencia oficial del condado de Oakland para prevención de desalojos, recibos de agua/energía y preescolar gratis.', 'Tenga a mano su dirección en Oakland y avisos de corte o desalojo.', '["Llame al (248) 209-2600 o visite olhsa.org", "Seleccione ayuda de vivienda o servicios", "Complete el registro con un coordinador de Oakland"]'::jsonb),
  ('olhsa-oakland-housing-aid', 'bs', 'OLHSA Oakland — Hitna pomoć za stanarinu i režije', 'Zvanična agencija okruga Oakland za sprečavanje deložacija, pomoć za vodu i grijanje te besplatan vrtić.', 'Pripremite adresu u okrugu Oakland i eventualnu opomenu.', '["Nazovite (248) 209-2600 ili posjetite olhsa.org", "Odaberite hitnu pomoć za stanovanje ili račune", "Završite prijavu sa koordinatorom"]'::jsonb),
  ('olhsa-oakland-housing-aid', 'bn', 'OLHSA ওকল্যান্ড — জরুরি ভাড়া, ইউটিলিটি ও উচ্ছেদ প্রতিরোধ', 'ওকল্যান্ড কাউন্টির সরকারি সংস্থা: উচ্ছেদ প্রতিরোধ, পানি/বিদ্যুৎ বিল সহায়তা এবং বিনামূল্যে প্রি-স্কুল।', 'ওকল্যান্ডের ঠিকানা ও কোনো নোটিশ থাকলে সাথে রাখুন।', '["(248) 209-2600 কল করুন বা olhsa.org দেখুন", "জরুরি আবাসন বা বিল সহায়তা বেছে নিন", "ওকল্যান্ড সমন্বয়কারীর সাথে আবেদন সম্পন্ন করুন"]'::jsonb),
  ('macomb-community-action', 'en', 'Macomb Community Action — County Utility, Rent & Heating Aid', 'Macomb County''s official office for emergency heat/electric bills, water affordability, rent relief, and senior meals.', 'Call with your Macomb County ZIP code and any shutoff or eviction notice.', '["Call (586) 469-6999", "Ask for the Community Action Center in Warren, Sterling Heights, or Clinton Twp", "Submit your emergency bill or rent request"]'::jsonb),
  ('macomb-community-action', 'ar', 'ماكومب للعمل المجتمعي — مساعدة الفواتير والإيجار في ماكومب', 'المكتب الرسمي لمقاطعة ماكومب لسداد فواتير التدفئة والكهرباء والمياه ومساعدة الإيجار.', 'اتصل مع الرمز البريدي وإشعار الفاتورة أو الإخلاء إن وُجد.', '["اتصل على 6999-469 (586)", "اطلب مركز العمل المجتمعي الأقرب إليك في ماكومب", "قدّم طلب مساعدة الفواتير أو الإيجار الطارئة"]'::jsonb),
  ('macomb-community-action', 'es', 'Macomb Community Action — Ayuda de Servicios y Renta en Macomb', 'Oficina oficial del condado de Macomb para facturas de calefacción, agua, renta de emergencia y comidas.', 'Llame con su código postal de Macomb y cualquier aviso de corte.', '["Llame al (586) 469-6999", "Pida el centro de acción comunitaria más cercano", "Envíe su solicitud de ayuda de emergencia"]'::jsonb),
  ('macomb-community-action', 'bs', 'Macomb Community Action — Pomoć okruga za režije i stanarinu', 'Zvanični ured okruga Macomb za hitne račune za grijanje, struju, vodu i stanarinu.', 'Nazovite sa poštanskim brojem u Macombu i eventualnom opomenom.', '["Nazovite (586) 469-6999", "Tražite najbliži centar u Warrenu, Sterling Heightsu ili Clinton Twpu", "Predajte zahtjev za hitnu pomoć"]'::jsonb),
  ('macomb-community-action', 'bn', 'ম্যাকম্ব কমিউনিটি অ্যাকশন — কাউন্টি ইউটিলিটি ও ভাড়া সহায়তা', 'ম্যাকম্ব কাউন্টির সরকারি অফিস: জরুরি হিটিং, বিদ্যুৎ, পানি বিল এবং বাড়ি ভাড়া সহায়তা।', 'ম্যাকম্বের জিপ কোড ও বকেয়া বিলের নোটিশ নিয়ে কল করুন।', '["(586) 469-6999 নম্বরে কল করুন", "নিকটতম ম্যাকম্ব কমিউনিটি অ্যাকশন সেন্টার চান", "জরুরি বিল বা ভাড়া সহায়তার আবেদন জমা দিন"]'::jsonb),
  ('dwihn-wayne-24-7-helpline', 'en', 'DWIHN 24/7 Helpline — Wayne County Detox, Addiction & Mental Health', 'Free 24/7 access line for Wayne County residents (uninsured or Medicaid): immediate addiction treatment, mobile crisis, and counseling.', 'No ID or insurance needed to call 24/7.', '["Call (800) 241-4949 anytime, day or night", "Ask for a free interpreter if needed", "Get connected directly to detox, outpatient recovery, or mobile crisis"]'::jsonb),
  ('dwihn-wayne-24-7-helpline', 'ar', 'خط طوارئ DWIHN 24/7 — علاج الإدمان والصحة النفسية في مقاطعة واين', 'خط مجاني على مدار الساعة لسكان مقاطعة واين وديربورن (بدون تأمين أو مع ميديكيد): إزالة سموم، دعم إدمان وصحة نفسية.', 'لا يُشترط وجود هوية أو تأمين صحي للاتصال.', '["اتصل على 4949-241 (800) في أي وقت", "اطلب مترجماً عربياً مجانياً", "احصل على تحويل فوري للعلاج أو فريق الأزمات المتنقل"]'::jsonb),
  ('dwihn-wayne-24-7-helpline', 'es', 'Línea 24/7 DWIHN — Desintoxicación, Adicciones y Salud Mental (Wayne)', 'Línea gratuita 24/7 en el condado de Wayne (sin seguro o Medicaid) para tratamiento de adicciones y crisis emocional.', 'No necesita identificación ni seguro para llamar.', '["Llame al (800) 241-4949 a cualquier hora", "Pida intérprete gratis en español", "Conéctese de inmediato a desintoxicación o crisis móvil"]'::jsonb),
  ('dwihn-wayne-24-7-helpline', 'bs', 'DWIHN 24/7 Linija — Detoksikacija, ovisnost i mentalno zdravlje (Wayne)', 'Besplatna 24/7 linija za okrug Wayne (bez osiguranja ili uz Medicaid): liječenje ovisnosti, mobilni krizni tim i savjetovanje.', 'Lična karta i osiguranje nisu potrebni za poziv.', '["Nazovite (800) 241-4949 u bilo koje doba", "Zatražite besplatnog prevodioca", "Dobijte direktan spoj za detoksikaciju ili kriznu pomoć"]'::jsonb),
  ('dwihn-wayne-24-7-helpline', 'bn', 'DWIHN ২৪/৭ হেল্পলাইন — ওয়েন কাউন্টি ডিটক্স, আসক্তি ও মানসিক স্বাস্থ্য', 'বীমা ছাড়াই ওয়েন কাউন্টির বাসিন্দাদের জন্য ২৪/৭ বিনামূল্যে ডিটক্স, আসক্তি চিকিৎসা ও মানসিক স্বাস্থ্য সহায়তা।', 'কল করতে পরিচয়পত্র বা স্বাস্থ্য বীমা লাগবে না।', '["দিন-রাত যেকোনো সময় (800) 241-4949 কল করুন", "প্রয়োজনে বাংলা দোভাষী চান", "সরাসরি ডিটক্স বা মোবাইল ক্রাইসিস টিমের সাথে যুক্ত হন"]'::jsonb),
  ('mariners-inn-detroit', 'en', 'Mariners Inn Detroit — 24/7 Addiction Treatment & Recovery Housing', 'Residential substance use treatment, shelter beds, recovery coaching, and job readiness in Midtown Detroit.', 'No insurance or ID required to start confidential 24/7 intake.', '["Call (313) 962-9446 any hour or walk in to 445 Ledyard St", "Ask for immediate recovery intake", "Get placed in residential treatment or recovery housing"]'::jsonb),
  ('mariners-inn-detroit', 'ar', 'مارينرز إن ديترويت — علاج الإدمان وسكن التعافي 24/7', 'برنامج إقامة لعلاج الإدمان ومأوى وتأهيل مهني وتدريب على التعافي وسط ديترويت.', 'لا يُشترط تأمين أو هوية لبدء التقييم السري على مدار الساعة.', '["اتصل على 9446-962 (313) في أي وقت أو توجه إلى 445 Ledyard St", "اطلب استقبال التعافي الفوري", "احصل على مكان في العلاج أو سكن التعافي"]'::jsonb),
  ('mariners-inn-detroit', 'es', 'Mariners Inn Detroit — Tratamiento de Adicciones y Vivienda 24/7', 'Tratamiento residencial para adicciones, refugio, apoyo en recuperación y empleo en Detroit.', 'No necesita seguro ni identificación para el ingreso 24/7.', '["Llame 24/7 al (313) 962-9446 o acuda a 445 Ledyard St", "Pida ingreso inmediato de recuperación", "Acceda a tratamiento residencial o vivienda de apoyo"]'::jsonb),
  ('mariners-inn-detroit', 'bs', 'Mariners Inn Detroit — 24/7 liječenje ovisnosti i smještaj za oporavak', 'Stacionarno liječenje ovisnosti, smještaj, savjetovanje i podrška za povratak na posao u Detroitu.', 'Osiguranje i dokumenti nisu potrebni za 24/7 prijem.', '["Nazovite (313) 962-9446 ili dođite na 445 Ledyard St", "Tražite hitan prijem za oporavak", "Uključite se u stacionarni program ili smještaj"]'::jsonb),
  ('mariners-inn-detroit', 'bn', 'মেরিনার্স ইন ডেট্রয়েট — ২৪/৭ আসক্তি চিকিৎসা ও রিকভারি আবাসন', 'মিডটাউন ডেট্রয়েটে আবাসিক আসক্তি চিকিৎসা, আশ্রয়, রিকভারি কোচিং এবং কর্মসংস্থান প্রস্তুতি।', 'গোপনীয় ২৪/৭ ইনটেকের জন্য বীমা বা পরিচয়পত্র লাগবে না।', '["যেকোনো সময় (313) 962-9446 কল করুন বা 445 Ledyard St এ যান", "তাৎক্ষণিক রিকভারি ইনটেক চান", "আবাসিক চিকিৎসা বা রিকভারি আবাসনে যুক্ত হন"]'::jsonb),
  ('salvation-army-harbor-light-detroit', 'en', 'Harbor Light Detroit — 24/7 Medical Detox & Inpatient Recovery', '24/7 medically supervised detox, inpatient residential rehab, and outpatient support regardless of ability to pay.', 'Walk in or call 24/7 — no insurance or ID barrier to seek detox.', '["Call (313) 361-6136 or (313) 556-5555 anytime", "Tell intake you need detox or recovery placement", "Arrive at 3737 Lawton St for 24/7 medical screening"]'::jsonb),
  ('salvation-army-harbor-light-detroit', 'ar', 'هاربر لايت ديترويت — إزالة سموم طبية وعلاج داخلي 24/7', 'إزالة سموم بإشراف طبي على مدار الساعة وعلاج داخلي وخارجي للإدمان مجاناً أو حسب القدرة.', 'تفضل بالحضور أو الاتصال 24/7 دون شرط تأمين أو هوية.', '["اتصل على 6136-361 (313) في أي ساعة", "أخبر الاستقبال بحاجتك لإزالة السموم أو العلاج", "توجه إلى 3737 Lawton St للفحص الطبي الفوري"]'::jsonb),
  ('salvation-army-harbor-light-detroit', 'es', 'Harbor Light Detroit — Desintoxicación Médica 24/7', 'Desintoxicación médica las 24 horas y rehabilitación residencial sin importar su capacidad de pago.', 'Puede llamar o acudir 24/7 sin seguro ni identificación.', '["Llame 24/7 al (313) 361-6136", "Indique que necesita desintoxicación o tratamiento", "Acuda a 3737 Lawton St para evaluación médica inmediata"]'::jsonb),
  ('salvation-army-harbor-light-detroit', 'bs', 'Harbor Light Detroit — 24/7 medicinska detoksikacija i rehabilitacija', 'Medicinski nadzirana detoksikacija 24/7 i stacionarni oporavak bez obzira na finansijske mogućnosti.', 'Nazovite ili dođite 24/7 — bez osiguranja i bez lične karte.', '["Nazovite (313) 361-6136 u bilo koje doba", "Recite da trebate detoksikaciju ili liječenje", "Dođite na 3737 Lawton St na medicinski prijem"]'::jsonb),
  ('salvation-army-harbor-light-detroit', 'bn', 'হারবার লাইট ডেট্রয়েট — ২৪/৭ মেডিকেল ডিটক্স ও আবাসিক চিকিৎসা', 'আর্থিক সামর্থ্য নির্বিশেষে ২৪/৭ চিকিৎসকের তত্ত্বাবধানে ডিটক্স এবং আবাসিক পুনর্বাসন চিকিৎসা।', 'বীমা বা পরিচয়পত্র ছাড়াই ২৪/৭ কল করুন বা সরাসরি যান।', '["যেকোনো সময় (313) 361-6136 কল করুন", "ডিটক্স বা চিকিৎসার প্রয়োজনের কথা জানান", "২৪/৭ মেডিকেল স্ক্রিনিংয়ের জন্য 3737 Lawton St এ যান"]'::jsonb),
  ('ochn-oakland-24-7-crisis', 'en', 'Oakland Community Health Network — 24/7 Recovery & Crisis Line', 'Free 24/7 Oakland County access for detox, addiction recovery, free Narcan kits, and urgent mental health support.', 'No insurance or ID required to call the 24/7 crisis line.', '["Call (888) 238-0611 24/7 (or non-emergency 248-464-6363)", "Request free interpreter support if needed", "Get matched to Oakland County detox, Narcan, or counseling"]'::jsonb),
  ('ochn-oakland-24-7-crisis', 'ar', 'شبكة أوكلاند للصحة المجتمعية (OCHN) — خط الأزمات وعلاج الإدمان 24/7', 'دعم مجاني على مدار الساعة في مقاطعة أوكلاند لإزالة السموم وعلاج الإدمان والناركان المجاني والصحة النفسية.', 'لا يُشترط تأمين أو هوية للاتصال بخط الأزمات.', '["اتصل 24/7 على 0611-238 (888)", "اطلب مترجماً مجانياً إن احتجت", "احصل على تحويل فوري للعلاج أو الناركان في أوكلاند"]'::jsonb),
  ('ochn-oakland-24-7-crisis', 'es', 'Oakland Community Health Network — Crisis y Adicciones 24/7', 'Acceso gratuito 24/7 en Oakland para desintoxicación, Narcan gratis y apoyo en salud mental.', 'No necesita seguro ni identificación para llamar.', '["Llame 24/7 al (888) 238-0611", "Solicite intérprete gratis si lo necesita", "Reciba conexión inmediata a tratamiento en Oakland"]'::jsonb),
  ('ochn-oakland-24-7-crisis', 'bs', 'Oakland Community Health Network — 24/7 krizna i linija za oporavak', 'Besplatan 24/7 pristup u okrugu Oakland za detoksikaciju, besplatan Narcan i mentalno zdravlje.', 'Osiguranje i dokumenti nisu potrebni za poziv.', '["Nazovite 24/7 na (888) 238-0611", "Tražite besplatnog prevodioca ako trebate", "Dobijte uputnicu za detoksikaciju ili savjetovanje"]'::jsonb),
  ('ochn-oakland-24-7-crisis', 'bn', 'ওকল্যান্ড কমিউনিটি হেলথ নেটওয়ার্ক — ২৪/৭ ক্রাইসিস ও রিকভারি লাইন', 'ওকল্যান্ড কাউন্টিতে ২৪/৭ বিনামূল্যে ডিটক্স, আসক্তি চিকিৎসা, বিনামূল্যে নারকান এবং মানসিক স্বাস্থ্য সহায়তা।', 'কল করতে বীমা বা পরিচয়পত্র লাগবে না।', '["২৪/৭ কল করুন: (888) 238-0611", "প্রয়োজনে বিনামূল্যে দোভাষী চান", "ওকল্যান্ডের ডিটক্স বা নারকান সহায়তায় যুক্ত হন"]'::jsonb),
  ('mccmh-macomb-24-7-crisis', 'en', 'Macomb County Mental Health & Addiction — 24/7 Crisis Center', '24/7 Macomb County crisis intervention, free Narcan resources, detox screening, and mental health counseling regardless of insurance.', 'No ID or insurance needed to call the 24/7 crisis line.', '["Call the 24/7 Macomb Crisis Line at (586) 307-9100", "Ask for substance use or crisis support (free interpreters available)", "Get immediate local Macomb care or mobile crisis response"]'::jsonb),
  ('mccmh-macomb-24-7-crisis', 'ar', 'الصحة النفسية وعلاج الإدمان في ماكومب (MCCMH) — طوارئ 24/7', 'تدخل أزمات على مدار الساعة في مقاطعة ماكومب، ناركان مجاني، وتقييم لعلاج الإدمان دون اشتراط تأمين.', 'لا يلزم هوية أو تأمين للاتصال بخط الطوارئ.', '["اتصل بخط طوارئ ماكومب 24/7 على 9100-307 (586)", "اطلب دعم الإدمان أو الأزمات النفسية مع مترجم مجاني", "احصل على رعاية فورية أو فريق طوارئ متنقل"]'::jsonb),
  ('mccmh-macomb-24-7-crisis', 'es', 'Salud Mental y Adicciones de Macomb (MCCMH) — Crisis 24/7', 'Intervención de crisis 24/7 en Macomb, Narcan gratis, evaluación de desintoxicación y consejería sin importar seguro.', 'No requiere identificación ni seguro para llamar.', '["Llame 24/7 al (586) 307-9100", "Pida apoyo en adicciones o crisis (intérprete gratis)", "Reciba atención local inmediata en Macomb"]'::jsonb),
  ('mccmh-macomb-24-7-crisis', 'bs', 'Macomb Mentalno Zdravlje i Ovisnosti (MCCMH) — 24/7 Krizna Linija', '24/7 krizna pomoć u okrugu Macomb, besplatan Narcan, detoksikacija i psihološka podrška bez obzira na osiguranje.', 'Lična karta i osiguranje nisu potrebni za krizni poziv.', '["Nazovite 24/7 Macomb liniju na (586) 307-9100", "Tražite podršku za ovisnost ili krizu (besplatan prevodilac)", "Dobijte odmah lokalnu pomoć u Macombu"]'::jsonb),
  ('mccmh-macomb-24-7-crisis', 'bn', 'ম্যাকম্ব কাউন্টি মানসিক স্বাস্থ্য ও আসক্তি সহায়তা — ২৪/৭ ক্রাইসিস লাইন', 'বীমা ছাড়াই ম্যাকম্ব কাউন্টিতে ২৪/৭ ক্রাইসিস সহায়তা, বিনামূল্যে নারকান, ডিটক্স স্ক্রিনিং ও কাউন্সেলিং।', '২৪/৭ কল করতে পরিচয়পত্র বা বীমা লাগবে না।', '["২৪/৭ কল করুন: (586) 307-9100", "আসক্তি বা মানসিক সংকটের সহায়তা চান (বিনামূল্যে দোভাষী)", "তাৎক্ষণিক স্থানীয় সেবা বা মোবাইল ক্রাইসিস সহায়তা নিন"]'::jsonb),
  ('huda-free-clinic-detroit', 'en', 'HUDA Clinic — 100% Free Doctor, Dental, Mental Health & Meds', 'Completely free medical, dental, vision, mental health care, and in-house free pharmacy for uninsured Metro Detroit adults.', 'No insurance, no copay, and welcoming to newcomers regardless of status.', '["Call (313) 865-8446 or request an appointment at hudaclinic.org", "Bring any current medication bottles if you have them", "See a doctor, dentist, or pharmacist completely free"]'::jsonb),
  ('huda-free-clinic-detroit', 'ar', 'عيادة هدى المجانية — طب عام، أسنان، نظر وصيدلية مجانية 100%', 'رعاية طبية وطب أسنان وفحص نظر وصحة نفسية وصيدلية داخلية مجانية بالكامل لغير المؤمّنين في ديترويت.', 'بدون تأمين صحي، بدون أي رسوم، وترحيب كامل بالقادمين الجدد.', '["اتصل على 8446-865 (313) أو احجز عبر hudaclinic.org", "أحضر علب الأدوية الحالية إن وُجدت", "احصل على كشف طبي وأسنان وأدوية مجاناً بالكامل"]'::jsonb),
  ('huda-free-clinic-detroit', 'es', 'HUDA Clinic — Médico, Dentista, Salud Mental y Farmacia 100% Gratis', 'Atención médica, dental, visual, mental y farmacia interna totalmente gratuita para personas sin seguro.', 'Sin seguro, sin pagos y abierta a recién llegados sin importar estatus.', '["Llame al (313) 865-8446 o pida cita en hudaclinic.org", "Traiga sus frascos de medicinas actuales si tiene", "Reciba consulta médica, dental y medicinas gratis"]'::jsonb),
  ('huda-free-clinic-detroit', 'bs', 'HUDA Klinika — 100% besplatan doktor, stomatolog i apoteka', 'Potpuno besplatna opća medicina, stomatologija, pregled vida, mentalno zdravlje i lijekovi za neosigurane.', 'Bez osiguranja, bez naplate, otvoreno za sve nove stanovnike.', '["Nazovite (313) 865-8446 ili zakažite na hudaclinic.org", "Ponesite bočice lijekova ako ih trenutno pijete", "Obavite pregled i preuzmite lijekove potpuno besplatno"]'::jsonb),
  ('huda-free-clinic-detroit', 'bn', 'হুদা ক্লিনিক — ১০০% বিনামূল্যে ডাক্তার, ডেন্টাল ও ফ্রি ফার্মেসি', 'বীমাহীন মেট্রো ডেট্রয়েট বাসিন্দাদের জন্য সম্পূর্ণ বিনামূল্যে চিকিৎসা, দাঁতের চিকিৎসা, চোখ পরীক্ষা এবং ওষুধ।', 'স্বাস্থ্য বীমা বা কোনো ফি লাগবে না; নতুনদের জন্য উন্মুক্ত।', '["(313) 865-8446 কল করুন বা hudaclinic.org এ সময় নিন", "বর্তমান কোনো ওষুধ থাকলে সাথে আনুন", "সম্পূর্ণ বিনামূল্যে ডাক্তার ও ওষুধ নিন"]'::jsonb),
  ('chass-center-detroit', 'en', 'CHASS Center — Bilingual Primary Care, Pediatrics, Prenatal & WIC', 'Full-service community clinic for children, expectant mothers, and adults — no one is turned away for inability to pay or lack of insurance.', 'No insurance needed; sliding scale starts at $0 for qualifying families.', '["Call (313) 849-3920 or walk in to 5635 W Fort St", "Ask for new patient registration in English, Spanish, or Arabic", "Access pediatrics, prenatal care, dental, and WIC on site"]'::jsonb),
  ('chass-center-detroit', 'ar', 'مركز تشاس الصحي (CHASS) — رعاية أسرية وأطفال وحوامل وWIC', 'عيادة مجتمعية متكاملة للأطفال والحوامل والبالغين — لا يُرفض أي مريض لعدم وجود تأمين أو القدرة على الدفع.', 'لا يُشترط تأمين صحي؛ رسوم مرنة تبدأ من صفر دولار.', '["اتصل على 3920-849 (313) أو زر 5635 W Fort St", "اطلب تسجيل مريض جديد بالعربية أو الإنجليزية", "احصل على رعاية أطفال وحوامل وأسنان وWIC في مكان واحد"]'::jsonb),
  ('chass-center-detroit', 'es', 'CHASS Center — Clínica Bilingüe Familiar, Pediatría, Prenatal y WIC', 'Clínica comunitaria para niños, embarazadas y adultos en el suroeste de Detroit; nadie es rechazado por falta de seguro o dinero.', 'No necesita seguro médico; escala de tarifas desde $0.', '["Llame al (313) 849-3920 o acuda a 5635 W Fort St", "Pida registro de paciente nuevo en español", "Acceda a pediatría, cuidado prenatal, dental y WIC"]'::jsonb),
  ('chass-center-detroit', 'bs', 'CHASS Centar — Porodična klinika, pedijatrija, trudnoća i WIC', 'Zdravstveni centar za djecu, trudnice i odrasle — niko se ne odbija zbog nedostatka osiguranja ili novca.', 'Osiguranje nije potrebno; cijene počinju od $0.', '["Nazovite (313) 849-3920 ili dođite na 5635 W Fort St", "Zatražite upis novog pacijenta", "Koristite pedijatriju, stomatologiju i WIC na jednom mjestu"]'::jsonb),
  ('chass-center-detroit', 'bn', 'চ্যাস (CHASS) সেন্টার — শিশু, মাতৃস্বাস্থ্য, সাধারণ চিকিৎসা ও WIC', 'শিশু, গর্ভবতী মা ও প্রাপ্তবয়স্কদের পূর্ণাঙ্গ কমিউনিটি ক্লিনিক — বীমা বা টাকার অভাবে কাউকে ফেরানো হয় না।', 'স্বাস্থ্য বীমা লাগবে না; আয়ের ভিত্তিতে ফ্রি বা ন্যূনতম ফি।', '["(313) 849-3920 কল করুন বা 5635 W Fort St এ যান", "নতুন রোগী হিসেবে নিবন্ধন করুন", "শিশু, মাতৃস্বাস্থ্য, ডেন্টাল ও WIC সেবা নিন"]'::jsonb),
  ('gary-burnstein-clinic-pontiac', 'en', 'Dr. Gary Burnstein Clinic — 100% Free Oakland Medical, Dental & Pharmacy', 'High-quality, zero-cost primary medical care, dental treatments, and prescription medications for uninsured Oakland County adults.', 'Call to check eligibility for uninsured Oakland County adults (100% free).', '["Call (248) 309-3752 or apply at garyburnsteinclinic.org", "Complete a quick uninsured patient intake", "Receive free doctor visits, dental care, and prescriptions"]'::jsonb),
  ('gary-burnstein-clinic-pontiac', 'ar', 'عيادة د. غاري بيرنشتاين المجانية — طب وأسنان وصيدلية في أوكلاند', 'رعاية طبية وطب أسنان وأدوية بوصفة مجانية 100% للبالغين غير المؤمّنين في مقاطعة أوكلاند.', 'اتصل للتحقق من أهلية غير المؤمّنين (مجاني بالكامل).', '["اتصل على 3752-309 (248) أو زر garyburnsteinclinic.org", "أكمل تسجيل المريض السريع", "احصل على فحوصات طبية وأسنان وأدوية مجاناً"]'::jsonb),
  ('gary-burnstein-clinic-pontiac', 'es', 'Clínica Dr. Gary Burnstein — Médico, Dentista y Farmacia Gratis (Oakland)', 'Atención médica, dental y medicamentos recetados 100% gratis para adultos sin seguro en el condado de Oakland.', 'Llame para confirmar elegibilidad sin seguro (100% gratis).', '["Llame al (248) 309-3752 o visite garyburnsteinclinic.org", "Complete el registro rápido de paciente", "Reciba consultas médicas, dentales y medicinas gratis"]'::jsonb),
  ('gary-burnstein-clinic-pontiac', 'bs', 'Dr. Gary Burnstein Klinika — 100% besplatan doktor, zubar i lijekovi', 'Potpuno besplatna medicinska, stomatološka njega i lijekovi za neosigurane odrasle u okrugu Oakland.', 'Nazovite radi provjere uslova za neosigurane (100% besplatno).', '["Nazovite (248) 309-3752 ili posjetite garyburnsteinclinic.org", "Popunite kratku prijavu pacijenta", "Dobijte besplatne preglede i lijekove"]'::jsonb),
  ('gary-burnstein-clinic-pontiac', 'bn', 'ডা. গ্যারি বার্নস্টেইন ক্লিনিক — ওকল্যান্ডে ১০০% বিনামূল্যে চিকিৎসা ও ওষুধ', 'ওকল্যান্ড কাউন্টির বীমাহীন প্রাপ্তবয়স্কদের জন্য বিনামূল্যে ডাক্তার, দাঁতের চিকিৎসা ও প্রেসক্রিপশন ওষুধ।', 'যোগ্যতা জানতে কল করুন (সম্পূর্ণ বিনামূল্যে)।', '["(248) 309-3752 কল করুন বা garyburnsteinclinic.org দেখুন", "দ্রুত রোগী নিবন্ধন সম্পন্ন করুন", "বিনামূল্যে চিকিৎসা, ডেন্টাল ও ওষুধ নিন"]'::jsonb),
  ('mirc-detroit-legal', 'en', 'Michigan Immigrant Rights Center (MIRC) — Free Immigration Legal Aid', 'Free confidential immigration attorneys prioritizing low-income newcomers, domestic violence survivors, children, and humanitarian relief.', 'No ID needed to call the confidential intake line.', '["Call (734) 239-6863 Mon–Thu", "Leave a confidential message in your language if lines are busy", "Speak with an immigration legal advocate for free"]'::jsonb),
  ('mirc-detroit-legal', 'ar', 'مركز حقوق المهاجرين في ميشيغان (MIRC) — مساعدة قانونية مجانية', 'محامو هجرة مجانيون وسريون للقادمين الجدد ذوي الدخل المحدود والناجين من العنف والأطفال والقضايا الإنسانية.', 'لا يلزم تقديم هوية للاتصال بخط الاستقبال السري.', '["اتصل من الإثنين إلى الخميس على 6863-239 (734)", "اترك رسالة سرية باللغة العربية إذا كان الخط مشغولاً", "تحدث مجاناً مع محامي حقوق المهاجرين"]'::jsonb),
  ('mirc-detroit-legal', 'es', 'Michigan Immigrant Rights Center (MIRC) — Ayuda Legal Migratoria Gratis', 'Abogados de inmigración gratuitos y confidenciales para personas de bajos ingresos, sobrevivientes de violencia y niños.', 'No requiere identificación para llamar a la línea confidencial.', '["Llame de lunes a jueves al (734) 239-6863", "Deje un mensaje confidencial en español si está ocupado", "Hable gratis con un abogado de inmigración"]'::jsonb),
  ('mirc-detroit-legal', 'bs', 'Michigan Immigrant Rights Center (MIRC) — Besplatna imigraciona pravna pomoć', 'Besplatni i povjerljivi advokati za imigraciju za osobe niskih prihoda, djecu i humanitarne slučajeve.', 'Dokumenti nisu potrebni za povjerljivi poziv.', '["Nazovite (pon–čet) na (734) 239-6863", "Ostavite povjerljivu poruku ako je linija zauzeta", "Razgovarajte besplatno sa pravnim savjetnikom"]'::jsonb),
  ('mirc-detroit-legal', 'bn', 'মিশিগান ইমিগ্র্যান্ট রাইটস সেন্টার (MIRC) — বিনামূল্যে ইমিগ্রেশন আইনি সহায়তা', 'স্বল্প আয়ের নতুন অভিবাসী, শিশু ও মানবিক মামলার জন্য বিনামূল্যে গোপনীয় ইমিগ্রেশন আইনজীবী।', 'গোপনীয় ইনটেক লাইনে কল করতে পরিচয়পত্র লাগবে না।', '["সোম–বৃহস্পতি (734) 239-6863 নম্বরে কল করুন", "লাইন ব্যস্ত থাকলে বাংলায় গোপন বার্তা রাখুন", "বিনামূল্যে ইমিগ্রেশন আইনজীবীর পরামর্শ নিন"]'::jsonb),
  ('udm-law-immigration-clinic', 'en', 'Detroit Mercy Law Clinic — Free Immigration, Eviction & Veterans Legal Aid', 'Free legal representation supervised by licensed attorneys for immigration, housing eviction defense, and expungement.', 'No ID required to call for clinic intake.', '["Call (313) 596-0200", "Ask for the Immigration Law Clinic or Clinical Program intake", "Schedule a free legal screening downtown"]'::jsonb),
  ('udm-law-immigration-clinic', 'ar', 'عيادة ديترويت ميرسي القانونية — هجرة وإخلاء مجاناً', 'تمثيل قانوني مجاني بإشراف محامين مرخصين لقضايا الهجرة والدفاع ضد الإخلاء.', 'لا يلزم هوية للاتصال والاستفسار.', '["اتصل على 0200-596 (313)", "اطلب العيادة القانونية للهجرة أو السكن", "احجز موعد فحص قانوني مجاني"]'::jsonb),
  ('udm-law-immigration-clinic', 'es', 'Clínica Legal Detroit Mercy — Inmigración y Desalojos Gratis', 'Representación legal gratuita supervisada por abogados para inmigración, defensa ante desalojo y antecedentes.', 'No requiere identificación para llamar.', '["Llame al (313) 596-0200", "Pida la Clínica de Ley de Inmigración", "Programe su evaluación legal gratuita"]'::jsonb),
  ('udm-law-immigration-clinic', 'bs', 'Pravna klinika Detroit Mercy — Besplatna pravna pomoć za imigraciju i stanovanje', 'Besplatno pravno zastupanje pod nadzorom licenciranih advokata za imigraciju i odbranu od deložacije.', 'Dokumenti nisu potrebni za telefonski upit.', '["Nazovite (313) 596-0200", "Tražite Immigration Law Clinic", "Zakažite besplatan pravni razgovor"]'::jsonb),
  ('udm-law-immigration-clinic', 'bn', 'ডেট্রয়েট মার্সি ল ক্লিনিক — বিনামূল্যে ইমিগ্রেশন ও উচ্ছেদ আইনি সহায়তা', 'লাইসেন্সপ্রাপ্ত আইনজীবীদের তত্ত্বাবধানে ইমিগ্রেশন ও উচ্ছেদ মামলার সম্পূর্ণ বিনামূল্যে আইনি সহায়তা।', 'কল করে তথ্য জানতে পরিচয়পত্র লাগবে না।', '["(313) 596-0200 নম্বরে কল করুন", "ইমিগ্রেশন ল ক্লিনিক ইনটেক চান", "বিনামূল্যে আইনি স্ক্রিনিংয়ের সময় নিন"]'::jsonb),
  ('michigan-211-se-mi', 'en', '2-1-1 Southeast Michigan — 24/7 Live Multilingual Help Line', 'Dial 211 any time for live shelter beds, utility relief, food pantries, and crisis referrals in 180+ languages.', 'No ID required to ask for help.', '["Call 211", "Location: Detroit, Wayne County", "Ask for free local support in your language"]'::jsonb),
  ('michigan-211-se-mi', 'ar', 'خط 2-1-1 في جنوب شرق ميشيغان — مساعدة حية بـ 180 لغة 24/7', 'اتصل بـ 211 في أي وقت للحصول على مأوى وطعام ومساعدة فواتير بالعربية على مدار الساعة.', 'لا يُشترط وجود هوية لطلب المساعدة.', '["اتصل على 211", "الموقع: Detroit", "اطلب المساعدة المجانية بلغتك"]'::jsonb),
  ('michigan-211-se-mi', 'es', '2-1-1 Sureste de Michigan — Línea 24/7 en 180+ Idiomas', 'Marque 211 a cualquier hora para refugio, alimentos y facturas en español.', 'No requiere identificación para pedir ayuda.', '["Llame al 211", "Ubicación: Detroit", "Pida ayuda local gratuita en su idioma"]'::jsonb),
  ('michigan-211-se-mi', 'bs', '2-1-1 Jugoistočni Michigan — 24/7 linija na 180+ jezika', 'Nazovite 211 bilo kad za hitno sklonište, hranu i račune sa prevodiocem.', 'Lična karta nije potrebna za pomoć.', '["Nazovite 211", "Lokacija: Detroit", "Zatražite besplatnu lokalnu podršku"]'::jsonb),
  ('michigan-211-se-mi', 'bn', '2-1-1 দক্ষিণ-পূর্ব মিশিগান — ২৪/৭ ১৮০+ ভাষায় লাইভ হেল্পলাইন', 'যেকোনো সময় 211 ডায়াল করে বাংলায় আশ্রয়, খাবার ও বিল সহায়তার তথ্য নিন।', 'সাহায্য চাইতে পরিচয়পত্র লাগবে না।', '["কল করুন: 211", "অবস্থান: Detroit", "আপনার ভাষায় বিনামূল্যে স্থানীয় সহায়তা চান"]'::jsonb),
  ('wayne-county-wic-dearborn', 'en', 'Wayne County WIC — Free Baby Formula, Milk & Fresh Produce', 'Free nutrition cards, baby formula, fresh fruit, and breastfeeding support for pregnant/postpartum moms and kids under 5.', 'Bring any relevant notice or ID if available.', '["Call (800) 262-4784", "Location: Wayne, Wayne County", "Ask for free local support in your language"]'::jsonb),
  ('wayne-county-wic-dearborn', 'ar', 'برنامج WIC مقاطعة واين — حليب أطفال وفواكه وخضار مجانية', 'بطاقات تغذية مجانية وحليب أطفال وخضار طازجة للحوامل والأمهات والأطفال دون سن الخامسة.', 'أحضر أي إشعار أو مستند متوفر.', '["اتصل على (800) 262-4784", "الموقع: Wayne", "اطلب المساعدة المجانية بلغتك"]'::jsonb),
  ('wayne-county-wic-dearborn', 'es', 'WIC Condado de Wayne — Fórmula Infantil, Leche y Frutas Gratis', 'Tarjetas gratuitas de alimentos, fórmula infantil y apoyo para embarazadas y niños menores de 5 años.', 'Traiga cualquier aviso o documento si lo tiene.', '["Llame al (800) 262-4784", "Ubicación: Wayne", "Pida ayuda local gratuita en su idioma"]'::jsonb),
  ('wayne-county-wic-dearborn', 'bs', 'Wayne County WIC — Besplatna hrana za bebe, mlijeko i voće', 'Besplatna podrška za hranu, dohranu za bebe i svježe namirnice za trudnice i djecu do 5 godina.', 'Ponesite relevantne papire ako ih imate.', '["Nazovite (800) 262-4784", "Lokacija: Wayne", "Zatražite besplatnu lokalnu podršku"]'::jsonb),
  ('wayne-county-wic-dearborn', 'bn', 'ওয়েন কাউন্টি WIC — বিনামূল্যে শিশুখাদ্য, দুধ ও তাজা ফলমূল', 'গর্ভবতী মা ও ৫ বছরের কম বয়সী শিশুদের জন্য বিনামূল্যে পুষ্টি কার্ড, ফর্মুলা ও তাজা খাবার।', 'প্রাসঙ্গিক কোনো নোটিশ বা কাগজ থাকলে আনুন।', '["কল করুন: (800) 262-4784", "অবস্থান: Wayne", "আপনার ভাষায় বিনামূল্যে স্থানীয় সহায়তা চান"]'::jsonb),
  ('oakland-county-health-pontiac', 'en', 'Oakland County Health — Free Narcan, Vaccines, WIC & Testing', 'Public county clinic offering free Narcan kits, childhood/adult vaccines, WIC nutrition, and confidential testing.', 'No ID required to ask for help.', '["Call (800) 848-5533", "Location: Pontiac, Oakland County", "Ask for free local support in your language"]'::jsonb),
  ('oakland-county-health-pontiac', 'ar', 'صحة مقاطعة أوكلاند — ناركان مجاني ولقاحات وWIC وفحوصات', 'عيادة المقاطعة الرسمية: ناركان مجاني، تطعيمات، تغذية WIC وفحوصات سرية.', 'لا يُشترط وجود هوية لطلب المساعدة.', '["اتصل على (800) 848-5533", "الموقع: Pontiac", "اطلب المساعدة المجانية بلغتك"]'::jsonb),
  ('oakland-county-health-pontiac', 'es', 'Salud del Condado de Oakland — Narcan, Vacunas y WIC Gratis', 'Clínica pública del condado con Narcan gratis, vacunas, WIC y pruebas confidenciales.', 'No requiere identificación para pedir ayuda.', '["Llame al (800) 848-5533", "Ubicación: Pontiac", "Pida ayuda local gratuita en su idioma"]'::jsonb),
  ('oakland-county-health-pontiac', 'bs', 'Zdravstvo okruga Oakland — Besplatan Narcan, vakcine i WIC', 'Javna klinika okruga: besplatan Narcan, vakcine, WIC i povjerljiva testiranja.', 'Lična karta nije potrebna za pomoć.', '["Nazovite (800) 848-5533", "Lokacija: Pontiac", "Zatražite besplatnu lokalnu podršku"]'::jsonb),
  ('oakland-county-health-pontiac', 'bn', 'ওকল্যান্ড কাউন্টি স্বাস্থ্য বিভাগ — বিনামূল্যে নারকান, টিকা ও WIC', 'সরকারি ক্লিনিক: বিনামূল্যে নারকান কিট, টিকা, WIC পুষ্টি এবং গোপনীয় স্বাস্থ্য পরীক্ষা।', 'সাহায্য চাইতে পরিচয়পত্র লাগবে না।', '["কল করুন: (800) 848-5533", "অবস্থান: Pontiac", "আপনার ভাষায় বিনামূল্যে স্থানীয় সহায়তা চান"]'::jsonb),
  ('macomb-county-health-warren', 'en', 'Macomb County Health (Warren) — WIC, Free Narcan & Vaccines', 'Public health hub in Warren providing free Narcan kits, WIC nutrition cards, child immunizations, and health screenings.', 'No ID required to ask for help.', '["Call (586) 465-8090", "Location: Warren, Macomb County", "Ask for free local support in your language"]'::jsonb),
  ('macomb-county-health-warren', 'ar', 'صحة مقاطعة ماكومب (وارن) — WIC، ناركان مجاني وتطعيمات', 'مركز الصحة العامة في وارن: ناركان مجاني، تغذية WIC، وتطعيمات الأطفال.', 'لا يُشترط وجود هوية لطلب المساعدة.', '["اتصل على (586) 465-8090", "الموقع: Warren", "اطلب المساعدة المجانية بلغتك"]'::jsonb),
  ('macomb-county-health-warren', 'es', 'Salud del Condado de Macomb (Warren) — WIC, Narcan y Vacunas', 'Centro público en Warren con Narcan gratis, WIC y vacunas infantiles.', 'No requiere identificación para pedir ayuda.', '["Llame al (586) 465-8090", "Ubicación: Warren", "Pida ayuda local gratuita en su idioma"]'::jsonb),
  ('macomb-county-health-warren', 'bs', 'Zdravstvo okruga Macomb (Warren) — WIC, Narcan i vakcine', 'Javni centar u Warrenu: besplatan Narcan, WIC kartice i vakcinacija djece.', 'Lična karta nije potrebna za pomoć.', '["Nazovite (586) 465-8090", "Lokacija: Warren", "Zatražite besplatnu lokalnu podršku"]'::jsonb),
  ('macomb-county-health-warren', 'bn', 'ম্যাকম্ব কাউন্টি স্বাস্থ্য কেন্দ্র (ওয়ারেন) — WIC, ফ্রি নারকান ও টিকা', 'ওয়ারেনে সরকারি স্বাস্থ্য কেন্দ্র: বিনামূল্যে নারকান, WIC কার্ড এবং শিশুদের টিকা।', 'সাহায্য চাইতে পরিচয়পত্র লাগবে না।', '["কল করুন: (586) 465-8090", "অবস্থান: Warren", "আপনার ভাষায় বিনামূল্যে স্থানীয় সহায়তা চান"]'::jsonb),
  ('hamtramck-public-library-esl', 'en', 'Hamtramck Library — Free ESL, Computers, Printing & Welcome Help', 'Multilingual neighborhood hub with free internet, job computers, ESL study groups, and staff speaking Arabic, Bengali, and Bosnian.', 'No ID required to ask for help.', '["Call (313) 365-7050", "Location: Hamtramck, Wayne County", "Ask for free local support in your language"]'::jsonb),
  ('hamtramck-public-library-esl', 'ar', 'مكتبة هامترامك العامة — إنجليزية مجانية وحواسيب ودعم بالعربية والبنغالية', 'مركز حي متعدد اللغات: إنترنت وحواسيب مجانية، مجموعات تعلم الإنجليزية، وموظفون يتحدثون العربية والبنغالية والبوسنية.', 'لا يُشترط وجود هوية لطلب المساعدة.', '["اتصل على (313) 365-7050", "الموقع: Hamtramck", "اطلب المساعدة المجانية بلغتك"]'::jsonb),
  ('hamtramck-public-library-esl', 'es', 'Biblioteca Pública de Hamtramck — Inglés, Computadoras y Wi-Fi Gratis', 'Centro comunitario multilingüe con internet gratis, computadoras de empleo y apoyo de inglés.', 'No requiere identificación para pedir ayuda.', '["Llame al (313) 365-7050", "Ubicación: Hamtramck", "Pida ayuda local gratuita en su idioma"]'::jsonb),
  ('hamtramck-public-library-esl', 'bs', 'Javna biblioteka Hamtramck — Besplatan ESL, računari i bosanske knjige', 'Višejezični lokalni centar sa besplatnim internetom, računarima i podrškom na bosanskom, arapskom i bengalskom.', 'Lična karta nije potrebna za pomoć.', '["Nazovite (313) 365-7050", "Lokacija: Hamtramck", "Zatražite besplatnu lokalnu podršku"]'::jsonb),
  ('hamtramck-public-library-esl', 'bn', 'হ্যামট্রামক পাবলিক লাইব্রেরি — বিনামূল্যে ইংরেজি, কম্পিউটার ও বাংলা সহায়তা', 'বিনামূল্যে ওয়াই-ফাই, চাকরির কম্পিউটার, ESL অনুশীলন এবং বাংলা, আরবি ও বসনীয় ভাষার বই ও সহায়তা।', 'সাহায্য চাইতে পরিচয়পত্র লাগবে না।', '["কল করুন: (313) 365-7050", "অবস্থান: Hamtramck", "আপনার ভাষায় বিনামূল্যে স্থানীয় সহায়তা চান"]'::jsonb),
  ('dearborn-public-library-welcome', 'en', 'Dearborn Public Library — Free ESL, Citizenship & Job Computers', 'Walk-in municipal library offering free English conversation circles, citizenship test prep, Wi-Fi hotspots, and Arabic collections.', 'No ID required to ask for help.', '["Call (313) 943-2330", "Location: Dearborn, Wayne County", "Ask for free local support in your language"]'::jsonb),
  ('dearborn-public-library-welcome', 'ar', 'مكتبة ديربورن العامة — دروس إنجليزية مجانية والتحضير للجنسية', 'مكتبة عامة مجانية تقدم حلقات محادثة بالإنجليزية، التحضير لاختبار الجنسية، حواسيب للعمل ومصادر بالعربية.', 'لا يُشترط وجود هوية لطلب المساعدة.', '["اتصل على (313) 943-2330", "الموقع: Dearborn", "اطلب المساعدة المجانية بلغتك"]'::jsonb),
  ('dearborn-public-library-welcome', 'es', 'Biblioteca Pública de Dearborn — Inglés, Ciudadanía y Computadoras Gratis', 'Biblioteca municipal con círculos gratis de inglés, preparación para ciudadanía y computadoras públicas.', 'No requiere identificación para pedir ayuda.', '["Llame al (313) 943-2330", "Ubicación: Dearborn", "Pida ayuda local gratuita en su idioma"]'::jsonb),
  ('dearborn-public-library-welcome', 'bs', 'Javna biblioteka Dearborn — Besplatan engleski, državljanstvo i računari', 'Gradska biblioteka sa besplatnim časovima engleskog, pripremom za državljanstvo i računarima.', 'Lična karta nije potrebna za pomoć.', '["Nazovite (313) 943-2330", "Lokacija: Dearborn", "Zatražite besplatnu lokalnu podršku"]'::jsonb),
  ('dearborn-public-library-welcome', 'bn', 'ডিয়ারবর্ন পাবলিক লাইব্রেরি — বিনামূল্যে ESL, নাগরিকত্ব প্রস্তুতি ও কম্পিউটার', 'সরাসরি প্রবেশযোগ্য সরকারি লাইব্রেরি: বিনামূল্যে ইংরেজি অনুশীলন, নাগরিকত্ব প্রস্তুতি ও কম্পিউটার।', 'সাহায্য চাইতে পরিচয়পত্র লাগবে না।', '["কল করুন: (313) 943-2330", "অবস্থান: Dearborn", "আপনার ভাষায় বিনামূল্যে স্থানীয় সহায়তা চান"]'::jsonb),
  ('detroit-public-library-main', 'en', 'Detroit Public Library — Free Job Computers, ESL & Warming Space', 'Safe public daytime warming space with free Wi-Fi, resume & benefits computer help, ESL literacy, and no ID needed to walk in.', 'No ID required to ask for help.', '["Call (313) 481-1300", "Location: Detroit, Wayne County", "Ask for free local support in your language"]'::jsonb),
  ('detroit-public-library-main', 'ar', 'مكتبة ديترويت العامة — حواسيب مجانية للتوظيف وتدفئة نهارية ودروس إنجليزية', 'مساحة عامة دافئة وآمنة نهاراً مع إنترنت مجاني ومساعدة للسيرة الذاتية واللغة الإنجليزية دون اشتراط هوية للدخول.', 'لا يُشترط وجود هوية لطلب المساعدة.', '["اتصل على (313) 481-1300", "الموقع: Detroit", "اطلب المساعدة المجانية بلغتك"]'::jsonb),
  ('detroit-public-library-main', 'es', 'Biblioteca Pública de Detroit — Computadoras, Inglés y Espacio Cálido', 'Espacio público seguro con Wi-Fi gratis, ayuda para currículum, inglés y acceso sin identificación.', 'No requiere identificación para pedir ayuda.', '["Llame al (313) 481-1300", "Ubicación: Detroit", "Pida ayuda local gratuita en su idioma"]'::jsonb),
  ('detroit-public-library-main', 'bs', 'Javna biblioteka Detroit — Besplatni računari, ESL i topli prostor', 'Siguran dnevni prostor sa besplatnim internetom, pomoći za CV i engleski — ulaz bez dokumenata.', 'Lična karta nije potrebna za pomoć.', '["Nazovite (313) 481-1300", "Lokacija: Detroit", "Zatražite besplatnu lokalnu podršku"]'::jsonb),
  ('detroit-public-library-main', 'bn', 'ডেট্রয়েট পাবলিক লাইব্রেরি — ফ্রি কম্পিউটার, ESL ও উষ্ণ বিশ্রামস্থল', 'পরিচয়পত্র ছাড়াই প্রবেশযোগ্য নিরাপদ স্থান: বিনামূল্যে ওয়াই-ফাই, চাকরির আবেদন ও ইংরেজি সহায়তা।', 'সাহায্য চাইতে পরিচয়পত্র লাগবে না।', '["কল করুন: (313) 481-1300", "অবস্থান: Detroit", "আপনার ভাষায় বিনামূল্যে স্থানীয় সহায়তা চান"]'::jsonb),
  ('next-distro-michigan-narcan', 'en', 'NEXT Distro Michigan — Free Narcan Mailed Discreetly to Your Door', '100% free, anonymous naloxone (Narcan) overdose-reversal kits mailed in plain packaging anywhere in Wayne, Oakland, or Macomb.', 'No ID required to ask for help.', '["Open the official website link", "Location: Detroit, Wayne County", "Ask for free local support in your language"]'::jsonb),
  ('next-distro-michigan-narcan', 'ar', 'نكست ديسترو ميشيغان — ناركان مجاني يصل بالبريد بسرية تامة', 'أطقم ناركان مجانية 100% لإنقاذ حالات الجرعة الزائدة تُرسل في مظروف عادي سري لأي عنوان في ميشيغان.', 'لا يُشترط وجود هوية لطلب المساعدة.', '["افتح الرابط الرسمي", "الموقع: Detroit", "اطلب المساعدة المجانية بلغتك"]'::jsonb),
  ('next-distro-michigan-narcan', 'es', 'NEXT Distro Michigan — Narcan Gratis por Correo Discreto', 'Kits de Narcan 100% gratis enviados por correo en sobre discreto a cualquier dirección en Michigan.', 'No requiere identificación para pedir ayuda.', '["Abra el enlace oficial", "Ubicación: Detroit", "Pida ayuda local gratuita en su idioma"]'::jsonb),
  ('next-distro-michigan-narcan', 'bs', 'NEXT Distro Michigan — Besplatan Narcan diskretno poštom', '100% besplatni Narcan kompleti dostavljeni poštom u običnoj koverti širom Michigana.', 'Lična karta nije potrebna za pomoć.', '["Otvorite zvanični link", "Lokacija: Detroit", "Zatražite besplatnu lokalnu podršku"]'::jsonb),
  ('next-distro-michigan-narcan', 'bn', 'নেক্সট ডিস্ট্রো মিশিগান — গোপনীয় খামে বিনামূল্যে নারকান হোম ডেলিভারি', 'মিশিগানের যেকোনো ঠিকানায় সাধারণ গোপন খামে সম্পূর্ণ বিনামূল্যে নারকান কিট ডাকযোগে পাঠানো হয়।', 'সাহায্য চাইতে পরিচয়পত্র লাগবে না।', '["অফিশিয়াল ওয়েবসাইট দেখুন", "অবস্থান: Detroit", "আপনার ভাষায় বিনামূল্যে স্থানীয় সহায়তা চান"]'::jsonb),
  ('detroit-eviction-defense-ucchc', 'en', 'UCHC Detroit — Free Eviction Defense & Property Tax Foreclosure Help', 'Free Detroit tenant lawyers, 36th District Court eviction defense, and property tax foreclosure prevention.', 'No ID required to ask for help.', '["Call (313) 963-3310", "Location: Detroit, Wayne County", "Ask for free local support in your language"]'::jsonb),
  ('detroit-eviction-defense-ucchc', 'ar', 'ائتلاف الإسكان المجتمعي (UCHC) — دفاع مجاني ضد الإخلاء ومصادرة الضرائب', 'محامون مجانيون للمستأجرين في ديترويت للدفاع ضد الإخلاء ومنع مصادرة المنازل بسبب الضرائب.', 'لا يُشترط وجود هوية لطلب المساعدة.', '["اتصل على (313) 963-3310", "الموقع: Detroit", "اطلب المساعدة المجانية بلغتك"]'::jsonb),
  ('detroit-eviction-defense-ucchc', 'es', 'UCHC Detroit — Defensa Gratuita Contra Desalojos e Impuestos', 'Abogados gratuitos para inquilinos en Detroit, defensa en corte y prevención de ejecución fiscal.', 'No requiere identificación para pedir ayuda.', '["Llame al (313) 963-3310", "Ubicación: Detroit", "Pida ayuda local gratuita en su idioma"]'::jsonb),
  ('detroit-eviction-defense-ucchc', 'bs', 'UCHC Detroit — Besplatna odbrana od deložacije i poreznih ovrha', 'Besplatni advokati za stanare u Detroitu, odbrana na sudu i zaštita od gubitka doma zbog poreza.', 'Lična karta nije potrebna za pomoć.', '["Nazovite (313) 963-3310", "Lokacija: Detroit", "Zatražite besplatnu lokalnu podršku"]'::jsonb),
  ('detroit-eviction-defense-ucchc', 'bn', 'UCHC ডেট্রয়েট — বিনামূল্যে ভাড়াটিয়া উচ্ছেদ ও কর-জব্দ প্রতিরোধ', 'ডেট্রয়েটের ভাড়াটিয়াদের জন্য বিনামূল্যে উচ্ছেদ আইনি সহায়তা এবং বাড়ির কর-সংক্রান্ত জব্দ প্রতিরোধ।', 'সাহায্য চাইতে পরিচয়পত্র লাগবে না।', '["কল করুন: (313) 963-3310", "অবস্থান: Detroit", "আপনার ভাষায় বিনামূল্যে স্থানীয় সহায়তা চান"]'::jsonb),
  ('michigan-legal-help-portal', 'en', 'Michigan Legal Help — Free Do-It-Yourself Eviction, Family & Benefits Forms', 'Free official Michigan plain-language legal toolkits for eviction answers, child support, name changes, and protection orders.', 'No ID required to ask for help.', '["Open the official website link", "Location: Detroit, Wayne County", "Ask for free local support in your language"]'::jsonb),
  ('michigan-legal-help-portal', 'ar', 'المساعدة القانونية لميشيغان — نماذج وإرشادات قانونية مجانية 24/7', 'أدلة ونماذج قانونية رسمية مجانية بالعربية والإنجليزية لقضايا الإخلاء والأسرة وأوامر الحماية.', 'لا يُشترط وجود هوية لطلب المساعدة.', '["افتح الرابط الرسمي", "الموقع: Detroit", "اطلب المساعدة المجانية بلغتك"]'::jsonb),
  ('michigan-legal-help-portal', 'es', 'Michigan Legal Help — Formularios y Guías Legales Gratis 24/7', 'Guías y formularios legales gratuitos en español para desalojos, familia y órdenes de protección.', 'No requiere identificación para pedir ayuda.', '["Abra el enlace oficial", "Ubicación: Detroit", "Pida ayuda local gratuita en su idioma"]'::jsonb),
  ('michigan-legal-help-portal', 'bs', 'Michigan Legal Help — Besplatni pravni vodiči i obrasci 24/7', 'Zvanični besplatni online obrasci za deložacije, porodična pitanja i mjere zaštite u Michiganu.', 'Lična karta nije potrebna za pomoć.', '["Otvorite zvanični link", "Lokacija: Detroit", "Zatražite besplatnu lokalnu podršku"]'::jsonb),
  ('michigan-legal-help-portal', 'bn', 'মিশিগান লিগ্যাল হেল্প — বিনামূল্যে আইনি ফর্ম ও নির্দেশিকা ২৪/৭', 'উচ্ছেদ জবাব, পারিবারিক আইন ও সুরক্ষা আদেশের জন্য বিনামূল্যে সরকারি অনলাইন আইনি গাইড।', 'সাহায্য চাইতে পরিচয়পত্র লাগবে না।', '["অফিশিয়াল ওয়েবসাইট দেখুন", "অবস্থান: Detroit", "আপনার ভাষায় বিনামূল্যে স্থানীয় সহায়তা চান"]'::jsonb),
  ('matrix-human-services-detroit', 'en', 'Matrix Human Services — Eastside Pantry, Head Start & Youth Aid', 'Free food pantry, Head Start preschool, HIV/health navigation, and emergency support for Detroit youth and families.', 'No ID required to ask for help.', '["Call (313) 526-4000", "Location: Detroit, Wayne County", "Ask for free local support in your language"]'::jsonb),
  ('matrix-human-services-detroit', 'ar', 'ماتريكس للخدمات الإنسانية — مخزن طعام وحضانة ودعم للشباب والعائلات', 'مخزن طعام مجاني وحضانة Head Start ودعم طارئ للشباب والعائلات في شرق ديترويت.', 'لا يُشترط وجود هوية لطلب المساعدة.', '["اتصل على (313) 526-4000", "الموقع: Detroit", "اطلب المساعدة المجانية بلغتك"]'::jsonb),
  ('matrix-human-services-detroit', 'es', 'Matrix Human Services — Despensa, Head Start y Apoyo Juvenil', 'Despensa gratuita, preescolar Head Start y apoyo de emergencia para jóvenes y familias en Detroit.', 'No requiere identificación para pedir ayuda.', '["Llame al (313) 526-4000", "Ubicación: Detroit", "Pida ayuda local gratuita en su idioma"]'::jsonb),
  ('matrix-human-services-detroit', 'bs', 'Matrix Human Services — Hrana, vrtić Head Start i podrška za mlade', 'Besplatna ostava hrane, predškolski program Head Start i hitna pomoć za mlade i porodice u Detroitu.', 'Lična karta nije potrebna za pomoć.', '["Nazovite (313) 526-4000", "Lokacija: Detroit", "Zatražite besplatnu lokalnu podršku"]'::jsonb),
  ('matrix-human-services-detroit', 'bn', 'ম্যাট্রিক্স হিউম্যান সার্ভিসেস — খাদ্য প্যান্ট্রি, প্রি-স্কুল ও যুব সহায়তা', 'পূর্ব ডেট্রয়েটে বিনামূল্যে খাদ্য প্যান্ট্রি, Head Start প্রি-স্কুল এবং পরিবার ও যুব সহায়তা।', 'সাহায্য চাইতে পরিচয়পত্র লাগবে না।', '["কল করুন: (313) 526-4000", "অবস্থান: Detroit", "আপনার ভাষায় বিনামূল্যে স্থানীয় সহায়তা চান"]'::jsonb),
  ('covenant-house-michigan-youth', 'en', 'Covenant House Michigan — 24/7 Free Youth Shelter (Ages 18–24)', 'Safe 24/7 walk-in shelter, hot meals, medical care, GED/job training, and housing navigation for unhoused young adults 18–24.', 'No ID required to ask for help.', '["Call (313) 463-2000", "Location: Detroit, Wayne County", "Ask for free local support in your language"]'::jsonb),
  ('covenant-house-michigan-youth', 'ar', 'كوفينانت هاوس ميشيغان — مأوى آمن 24/7 للشباب (18–24 سنة)', 'مأوى مباشر على مدار الساعة ووجبات ورعاية طبية وتدريب مهني للشباب (18–24 سنة) دون شرط هوية.', 'لا يُشترط وجود هوية لطلب المساعدة.', '["اتصل على (313) 463-2000", "الموقع: Detroit", "اطلب المساعدة المجانية بلغتك"]'::jsonb),
  ('covenant-house-michigan-youth', 'es', 'Covenant House Michigan — Refugio 24/7 para Jóvenes (18–24 Años)', 'Refugio seguro sin cita 24/7, comidas calientes, salud y empleo para jóvenes de 18 a 24 años.', 'No requiere identificación para pedir ayuda.', '["Llame al (313) 463-2000", "Ubicación: Detroit", "Pida ayuda local gratuita en su idioma"]'::jsonb),
  ('covenant-house-michigan-youth', 'bs', 'Covenant House Michigan — 24/7 sklonište za mlade (18–24 godine)', 'Sigurno 24/7 sklonište bez najave, topli obroci, ljekar i podrška za posao za mlade od 18 do 24 godine.', 'Lična karta nije potrebna za pomoć.', '["Nazovite (313) 463-2000", "Lokacija: Detroit", "Zatražite besplatnu lokalnu podršku"]'::jsonb),
  ('covenant-house-michigan-youth', 'bn', 'কোভেন্যান্ট হাউস মিশিগান — ১৮–২৪ বছর বয়সীদের ২৪/৭ নিরাপদ আশ্রয়', '১৮–২৪ বছর বয়সী তরুণদের জন্য ২৪/৭ সরাসরি প্রবেশযোগ্য নিরাপদ আশ্রয়, গরম খাবার, চিকিৎসা ও চাকরি প্রশিক্ষণ।', 'সাহায্য চাইতে পরিচয়পত্র লাগবে না।', '["কল করুন: (313) 463-2000", "অবস্থান: Detroit", "আপনার ভাষায় বিনামূল্যে স্থানীয় সহায়তা চান"]'::jsonb)
) as t(slug, lang, title, plain_summary, what_to_bring, steps) on r.slug = t.slug
on conflict (resource_id, lang) do nothing;

-- Fix Detroit ZIP prefixes so 48212 (Hamtramck) and 48237 (Oak Park) never cross-match Detroit (H4)
update public.municipalities
set zip_prefixes = array['48201','48202','48203','48205','48207','48208','48209','48211','48214','48215','48226','48238']
where slug = 'detroit';

insert into public.municipalities (slug, name, county, state, zip_prefixes) values
  ('wayne', 'Wayne', 'Wayne', 'MI', array['48184'])
on conflict (slug) do nothing;

-- Protect domestic violence shelter survivors & mark non-street/mail/online/hotline services (H2, M8)
update public.resources
set
  address = 'Confidential Safe Shelter — Call 24/7 Helpline for safe placement',
  lat = null,
  lng = null,
  is_confidential_location = true
where slug in ('haven-oakland-dv-shelter', 'turning-point-macomb-dv', 'first-step-wayne-dv');

update public.resources
set
  lat = null,
  lng = null,
  is_confidential_location = true
where slug in ('cam-detroit-housing', 'next-distro-michigan-narcan', 'michigan-legal-help-portal', 'michigan-211-se-mi');

-- Normalize Migration #2 Arabic phone numbers to standard forward order (H8)
update public.resource_translations
set how_to_start_steps = replace(
  replace(
    replace(
      replace(
        replace(
          replace(
            replace(how_to_start_steps::text, '7010-842 (313)', '(313) 842-7010'),
            '9890-530 (313)', '(313) 530-9890'
          ),
          '2637-453 (866)', '(866) 453-2637'
        ),
        '3100-365 (313)', '(313) 365-3100'
      ),
      '4673-202 (833)', '(833) 202-4673'
    ),
    '0311-305 (313)', '(313) 305-0311'
  ),
  '8190-783 (888)', '(888) 783-8190'
)::jsonb
where lang = 'ar';

update public.starter_path_translations
set steps_json = replace(
  replace(
    replace(
      replace(steps_json::text, '4673-202 (833)', '(833) 202-4673'),
      '0311-305 (313)', '(313) 305-0311'
    ),
    '8190-783 (888)', '(888) 783-8190'
  ),
  '7233-799-800-1', '1-800-799-7233'
)::jsonb
where lang = 'ar';

-- Atomic approve_submission RPC (C2) — SECURITY INVOKER so RLS & verifier checks enforce in one transaction
create or replace function public.approve_submission(
  p_submission_id bigint,
  p_lat double precision default null,
  p_lng double precision default null
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_sub public.ingestion_submissions%rowtype;
  v_slug text;
  v_res_id bigint;
  v_source_url text;
  v_source_type text;
begin
  if not private.is_verifier() then
    raise exception 'Only authorized verifiers can approve submissions' using errcode = '42501';
  end if;

  select * into v_sub
  from public.ingestion_submissions
  where id = p_submission_id
    and moderation_status = 'pending'
  for update;

  if not found then
    raise exception 'Pending submission % not found or already moderated', p_submission_id;
  end if;

  v_slug := regexp_replace(lower(v_sub.org_name), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(both '-' from left(v_slug, 48)) || '-' || v_sub.id::text;
  v_source_url := case
    when v_sub.source_url is not null and v_sub.source_url ~ '^https?://[^\s@]+$' then v_sub.source_url
    else 'https://www.mi211.org/'
  end;
  v_source_type := case v_sub.input_type
    when 'municipal_url' then 'municipal'
    when 'social_post' then 'social_flyer'
    when 'flyer_image' then 'social_flyer'
    else 'nonprofit_site'
  end;

  insert into public.resources (
    slug, org_name, category, address, city, county, state, lat, lng,
    phone, website_url, source_url, source_type, hours_summary,
    is_free, no_id_required, walk_in, languages_spoken,
    status, last_verified_at, created_by
  ) values (
    v_slug,
    v_sub.org_name,
    v_sub.category,
    coalesce(nullif(trim(v_sub.address), ''), v_sub.city || ', MI'),
    v_sub.city,
    case when v_sub.county in ('Wayne', 'Oakland', 'Macomb') then v_sub.county else 'Wayne' end,
    'MI',
    p_lat,
    p_lng,
    v_sub.phone,
    v_sub.source_url,
    v_source_url,
    v_source_type,
    coalesce(nullif(trim(v_sub.hours_summary), ''), 'Check official source for hours'),
    v_sub.is_free,
    v_sub.no_id_required,
    v_sub.walk_in,
    case when coalesce(array_length(v_sub.languages_spoken, 1), 0) > 0 then v_sub.languages_spoken else array['en']::text[] end,
    'verified',
    now(),
    (select auth.uid())
  )
  returning id into v_res_id;

  insert into public.resource_translations (
    resource_id, lang, title, plain_summary, what_to_bring, how_to_start_steps
  ) values (
    v_res_id,
    'en',
    v_sub.org_name,
    v_sub.raw_text,
    case when v_sub.no_id_required then 'No ID required.' else 'Check official source for required documents.' end,
    jsonb_build_array(
      case when v_sub.phone is not null then 'Call ' || v_sub.phone || ' or visit ' || coalesce(nullif(trim(v_sub.address), ''), v_sub.city) else 'Visit ' || coalesce(nullif(trim(v_sub.address), ''), v_sub.city) end,
      'Hours: ' || coalesce(nullif(trim(v_sub.hours_summary), ''), 'Check official source')
    )
  );

  update public.ingestion_submissions
  set moderation_status = 'approved',
      published_resource_id = v_res_id
  where id = v_sub.id;

  insert into public.verification_logs (resource_id, verifier_user_id, action, note)
  values (v_res_id, (select auth.uid()), 'approved', 'Approved atomically from submission #' || v_sub.id::text);

  return v_res_id;
end;
$$;

revoke execute on function public.approve_submission(bigint, double precision, double precision) from public, anon;
grant execute on function public.approve_submission(bigint, double precision, double precision) to authenticated;

-- Hardened universal_search RPC: escapes LIKE wildcards & requires 3+ digits for ZIP prefix matching (M3)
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
      '%' || replace(replace(replace(lower(trim(coalesce(search_query, ''))), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat,
      (length(trim(coalesce(search_query, ''))) >= 3 and trim(coalesce(search_query, '')) ~ '^[0-9]+$') as is_zip_q,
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
        when lower(coalesce(pref.title, '')) like p.pat escape '\' then 100
        when lower(sp.category) like p.pat escape '\' then 92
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
        lower(sp.category) like p.pat escape '\'
        or lower(sp.slug) like p.pat escape '\'
        or exists (
          select 1
          from public.starter_path_translations any_t
          where any_t.starter_path_id = sp.id
            and (
              lower(any_t.title) like p.pat escape '\'
              or lower(any_t.subtitle) like p.pat escape '\'
              or lower(any_t.steps_json::text) like p.pat escape '\'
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
        when r.no_id_required and (lower(p.raw_q) like '%no id%' or lower(p.raw_q) like '%بدون هوية%' or lower(p.raw_q) like '%sin id%' or lower(p.raw_q) like '%bez lične%' or lower(p.raw_q) like '%আইডি লাগে না%') then 'No ID Needed'
        when r.walk_in and (lower(p.raw_q) like '%walk%' or lower(p.raw_q) like '%حضور مباشر%' or lower(p.raw_q) like '%sin cita%' or lower(p.raw_q) like '%bez najave%' or lower(p.raw_q) like '%সরাসরি%') then 'Walk-In Welcome'
        when p.is_zip_q and exists (
          select 1 from public.municipalities m
          where lower(m.name) = lower(r.city)
            and exists (select 1 from unnest(m.zip_prefixes) z where p.raw_q like z || '%' or z like p.raw_q || '%')
        ) then 'Matched ZIP · ' || r.city
        else r.city || ' · ' || r.county || ' County'
      end as match_hint,
      case
        when lower(coalesce(pref.title, r.org_name)) like p.pat escape '\' then 98
        when lower(r.org_name) like p.pat escape '\' then 95
        when lower(r.city) like p.pat escape '\' or lower(r.county) like p.pat escape '\' then 90
        when lower(r.category) like p.pat escape '\' then 86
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
        lower(r.org_name) like p.pat escape '\'
        or lower(r.city) like p.pat escape '\'
        or lower(r.county) like p.pat escape '\'
        or lower(r.address) like p.pat escape '\'
        or lower(r.category) like p.pat escape '\'
        or lower(r.hours_summary) like p.pat escape '\'
        or (r.no_id_required and (lower(p.raw_q) like '%no id%' or lower(p.raw_q) like '%بدون هوية%' or lower(p.raw_q) like '%sin id%' or lower(p.raw_q) like '%bez lične%' or lower(p.raw_q) like '%আইডি লাগে না%'))
        or (r.walk_in and (lower(p.raw_q) like '%walk%' or lower(p.raw_q) like '%حضور مباشر%' or lower(p.raw_q) like '%sin cita%' or lower(p.raw_q) like '%bez najave%' or lower(p.raw_q) like '%সরাসরি%'))
        or (p.is_zip_q and exists (
          select 1 from public.municipalities m
          where lower(m.name) = lower(r.city)
            and exists (
              select 1 from unnest(m.zip_prefixes) z
              where p.raw_q like z || '%' or z like p.raw_q || '%'
            )
        ))
        or exists (
          select 1
          from public.resource_translations any_t
          where any_t.resource_id = r.id
            and (
              lower(any_t.title) like p.pat escape '\'
              or lower(any_t.plain_summary) like p.pat escape '\'
              or lower(any_t.what_to_bring) like p.pat escape '\'
              or lower(any_t.how_to_start_steps::text) like p.pat escape '\'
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
        lower(m.name) like p.pat escape '\'
        or lower(m.county) like p.pat escape '\'
        or (p.is_zip_q and exists (
          select 1 from unnest(m.zip_prefixes) z
          where p.raw_q like z || '%' or z like p.raw_q || '%'
        ))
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

-- Single-round-trip bundle RPC (SECURITY INVOKER -> respects RLS automatically)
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
          'phone', r.phone,
          'website_url', r.website_url,
          'source_url', r.source_url,
          'source_type', r.source_type,
          'hours_summary', r.hours_summary,
          'is_free', r.is_free,
          'no_id_required', r.no_id_required,
          'walk_in', r.walk_in,
          'languages_spoken', r.languages_spoken,
          'status', r.status,
          'last_verified_at', r.last_verified_at
        )
        order by r.id asc
      )
      from public.resources r
      where r.status = 'verified'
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
    ), '[]'::jsonb)
  );
$$;

grant execute on function public.get_hub_bundle() to anon, authenticated;
