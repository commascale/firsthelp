-- Migration #5: Sanctioned social feed connectors, auto-expiring pop-up events, and Verifier Freshness Radar

-- 1. Expand ingestion_submissions for social channels, event windows, and feed deduplication
alter table public.ingestion_submissions
  add column if not exists is_event boolean not null default false,
  add column if not exists event_starts_at timestamptz,
  add column if not exists event_ends_at timestamptz,
  add column if not exists source_channel text not null default 'manual_form'
    check (source_channel in (
      'manual_form',
      'instagram_caption',
      'facebook_post',
      'whatsapp_flyer',
      'bluesky_feed',
      'rss_ical_feed',
      'meta_partner_api',
      'newsletter_email'
    )),
  add column if not exists external_post_id text;

create unique index if not exists ingestion_submissions_external_post_uidx
  on public.ingestion_submissions (external_post_id)
  where external_post_id is not null;

create index if not exists resources_active_events_idx
  on public.resources (event_ends_at)
  where is_event = true and status = 'verified';

-- 2. Connected Sanctioned Social & Civic Feed Sources (public transparency + verifier sync)
create table if not exists public.social_feed_sources (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) <= 160),
  platform text not null check (platform in ('bluesky', 'rss', 'ical', 'meta_graph', 'newsletter', 'community_social')),
  handle_or_url text not null unique check (char_length(handle_or_url) <= 500),
  county text not null default 'Wayne' check (county in ('Wayne', 'Oakland', 'Macomb', 'Regional')),
  default_category text not null default 'food' check (default_category in ('newcomer', 'food', 'addiction', 'housing', 'health', 'legal')),
  description text not null default '' check (char_length(description) <= 400),
  is_active boolean not null default true,
  last_synced_at timestamptz,
  last_sync_status text not null default 'ready' check (char_length(last_sync_status) <= 120),
  items_imported integer not null default 0,
  created_by text default auth.uid(),
  created_at timestamptz not null default now()
);

alter table public.social_feed_sources enable row level security;

create policy "social_feeds_public_select_active" on public.social_feed_sources
  for select to anon, authenticated
  using (is_active = true or private.is_verifier());

create policy "social_feeds_verifier_insert" on public.social_feed_sources
  for insert to authenticated
  with check (private.is_verifier());

create policy "social_feeds_verifier_update" on public.social_feed_sources
  for update to authenticated
  using (private.is_verifier())
  with check (private.is_verifier());

create policy "social_feeds_verifier_delete" on public.social_feed_sources
  for delete to authenticated
  using (private.is_verifier());

grant select on public.social_feed_sources to anon, authenticated;
grant insert, update, delete on public.social_feed_sources to authenticated;

-- Seed sanctioned Metro Detroit social & open civic feed connectors
insert into public.social_feed_sources (
  name, platform, handle_or_url, county, default_category, description, is_active, last_sync_status
) values
  (
    'Detroit Free Press & Civic Alerts (Bluesky Public Feed)',
    'bluesky',
    'detroitmi.gov',
    'Wayne',
    'housing',
    'Open AT-Protocol public social feed for official Detroit civic & warming-center updates (no scraping, zero API key).',
    true,
    'ready'
  ),
  (
    'City of Detroit Official News & Services (RSS)',
    'rss',
    'https://detroitmi.gov/news/rss.xml',
    'Wayne',
    'housing',
    'Official municipal RSS feed scanned for warming centers, free food distributions, and resident utility clinics.',
    true,
    'ready'
  ),
  (
    'Instagram / Facebook / WhatsApp Flyer Paste Intake',
    'community_social',
    'https://preview-agbb--firsthelp.amplify.app/submit',
    'Regional',
    'food',
    'Authorized local volunteers & nonprofits paste messy IG/FB/WhatsApp flyers -> instant auto-extraction -> verifier approval.',
    true,
    'active'
  ),
  (
    'Partner Nonprofit Facebook & Instagram Pages (Meta Graph API)',
    'meta_graph',
    'meta-partner://opt-in-pages',
    'Regional',
    'food',
    'Sanctioned Meta Graph API connector for opt-in Metro Detroit nonprofit Business Pages (set META_PAGE_ACCESS_TOKEN secret).',
    true,
    'awaiting_partner_token'
  ),
  (
    'Nonprofit Weekly Newsletter Forwarding Intake',
    'newsletter',
    'mailto:flyers@firsthelp.local',
    'Regional',
    'newcomer',
    'Nonprofits and houses of worship CC their weekly Mailchimp/Constant Contact flyers straight into the verifier queue.',
    true,
    'ready'
  )
on conflict (handle_or_url) do nothing;

-- 3. Seed 3 live recurring Metro Detroit Pop-Up Community Drives (auto-expiring events)
insert into public.resources (
  slug, org_name, category, address, city, county, state, lat, lng, phone, website_url, source_url, source_type,
  hours_summary, is_free, no_id_required, walk_in, languages_spoken, is_event, event_starts_at, event_ends_at, status, last_verified_at
) values
  (
    'forgotten-harvest-weekly-mobile-oak-park',
    'Forgotten Harvest — Weekly Mobile Pantry Drive',
    'food',
    '15000 W Eight Mile Rd, Oak Park, MI 48237',
    'Oak Park', 'Oakland', 'MI', 42.4455, -83.1915,
    '(248) 967-1500', 'https://www.forgottenharvest.org/', 'https://www.forgottenharvest.org/find-food/', 'social_flyer',
    'Weekly Pop-Up Drive · Fresh produce & pantry box · Check site for day',
    true, true, true, array['en', 'ar', 'es'],
    true, now() + interval '1 day', now() + interval '45 days', 'verified', now()
  ),
  (
    'gleaners-eastside-mobile-pantry-detroit',
    'Gleaners — Weekly Drive-Up Mobile Food Distribution',
    'food',
    '2131 Beaufait St, Detroit, MI 48207',
    'Detroit', 'Wayne', 'MI', 42.3542, -83.0105,
    '(866) 453-2637', 'https://www.gcfb.org/', 'https://www.gcfb.org/get-help/', 'social_flyer',
    'Weekly Pop-Up Drive-Up · Fresh groceries, no ID or proof of income',
    true, true, true, array['en', 'ar', 'es', 'bn'],
    true, now() + interval '2 days', now() + interval '45 days', 'verified', now()
  ),
  (
    'dearborn-library-weekly-esl-circle',
    'Dearborn Public Library — Weekly Newcomer ESL Conversation Circle',
    'newcomer',
    '16301 Michigan Ave, Dearborn, MI 48126',
    'Dearborn', 'Wayne', 'MI', 42.3189, -83.2035,
    '(313) 943-2330', 'https://dearbornlibrary.org/', 'https://dearbornlibrary.org/', 'social_flyer',
    'Weekly Drop-In Pop-Up · Beginner English & welcome navigation',
    true, true, true, array['en', 'ar'],
    true, now() + interval '3 days', now() + interval '45 days', 'verified', now()
  )
on conflict (slug) do update set
  is_event = true,
  event_starts_at = excluded.event_starts_at,
  event_ends_at = excluded.event_ends_at,
  last_verified_at = now();

with r as (select id, slug from public.resources)
insert into public.resource_translations (resource_id, lang, title, plain_summary, what_to_bring, how_to_start_steps)
select r.id, t.lang, t.title, t.plain_summary, t.what_to_bring, t.steps::jsonb
from r
join (
  values
  ('forgotten-harvest-weekly-mobile-oak-park', 'en', 'Pop-Up Food Drive — Forgotten Harvest Mobile Pantry', 'Weekly fresh produce, dairy, and grocery box pop-up serving Oakland, Wayne & Macomb. Auto-expires after schedule window.', 'No ID needed. Clear trunk space or bring reusable bags.', '["Verify this week''s exact pickup slot at forgottenharvest.org/find-food", "Arrive during the pop-up distribution window", "Receive free fresh groceries — walk-up or drive-up"]'),
  ('forgotten-harvest-weekly-mobile-oak-park', 'ar', 'توزيع طعام متنقل هذا الأسبوع — فورغوتن هارفست', 'توزيع أسبوعي مؤقت للخضار الطازجة وسلال الغذاء المجانية في أوكلاند وواين وماكومب.', 'لا يُشترط وجود هوية. أحضر أكياساً أو أفرغ صندوق السيارة.', '["تحقق من موعد هذا الأسبوع على forgottenharvest.org/find-food", "احضر خلال وقت التوزيع المتنقل", "استلم سلة خضار وطعام مجانية مباشرة"]'),
  ('forgotten-harvest-weekly-mobile-oak-park', 'es', 'Entrega Móvil de Alimentos Esta Semana — Forgotten Harvest', 'Distribución semanal gratuita de frutas, verduras y caja familiar para Oakland, Wayne y Macomb.', 'Sin identificación. Traiga bolsas o espacio en el maletero.', '["Confirme el horario de esta semana en forgottenharvest.org/find-food", "Llegue durante la ventana de entrega", "Reciba alimentos frescos gratis a pie o en auto"]'),
  ('forgotten-harvest-weekly-mobile-oak-park', 'bs', 'Sedmična mobilna podjela hrane — Forgotten Harvest', 'Sedmična besplatna podjela svježeg povrća i namirnica za okruge Oakland, Wayne i Macomb.', 'Lična karta nije potrebna. Ponesite kese ili oslobodite gepek.', '["Provjerite termin ove sedmice na forgottenharvest.org/find-food", "Dođite u terminu podjele", "Preuzmite besplatne svježe namirnice"]'),
  ('forgotten-harvest-weekly-mobile-oak-park', 'bn', 'এই সপ্তাহের মোবাইল খাদ্য বিতরণ — ফরগটেন হার্ভেস্ট', 'ওকল্যান্ড, ওয়েন ও ম্যাকম্বের জন্য সাপ্তাহিক বিনামূল্যে তাজা সবজি ও বাজার বিতরণ।', 'পরিচয়পত্র লাগবে না। ব্যাগ আনুন বা গাড়ির ট্রাঙ্ক খালি রাখুন।', '["forgottenharvest.org/find-food এ এই সপ্তাহের সময় দেখুন", "বিতরণের সময়ে পৌঁছান", "বিনামূল্যে তাজা খাবার সংগ্রহ করুন"]'),

  ('gleaners-eastside-mobile-pantry-detroit', 'en', 'Pop-Up Drive-Up Pantry — Gleaners Weekly Distribution', 'Weekly community drive-up and walk-up fresh food distribution in Detroit — zero registration, zero ID barrier.', 'No ID or proof of income needed. Share household size only.', '["Confirm this week''s pickup window at gcfb.org/get-help or (866) 453-2637", "Drive or walk up during distribution hours", "Receive free fresh produce and pantry staples"]'),
  ('gleaners-eastside-mobile-pantry-detroit', 'ar', 'حملة توزيع غذاء بالسيارة هذا الأسبوع — غلينرز ديترويت', 'توزيع مجاني أسبوعي للخضار والمواد الغذائية في ديترويت دون تسجيل أو هوية.', 'لا يلزم هوية أو إثبات دخل. يكفي ذكر عدد أفراد الأسرة.', '["أكد موعد هذا الأسبوع عبر gcfb.org/get-help أو (866) 453-2637", "تفضل بالسيارة أو سيراً خلال ساعات التوزيع", "استلم سلة غذائية طازجة مجاناً"]'),
  ('gleaners-eastside-mobile-pantry-detroit', 'es', 'Entrega en Auto Esta Semana — Gleaners Detroit', 'Distribución semanal gratuita de alimentos frescos en Detroit sin registro ni identificación.', 'Sin identificación ni prueba de ingresos. Solo indique el tamaño del hogar.', '["Confirme el horario en gcfb.org/get-help o al (866) 453-2637", "Pase en auto o a pie durante la entrega", "Reciba alimentos frescos gratis"]'),
  ('gleaners-eastside-mobile-pantry-detroit', 'bs', 'Sedmična drive-up podjela hrane — Gleaners Detroit', 'Besplatna sedmična podjela svježe hrane u Detroitu bez registracije i dokumenata.', 'Dokumenti i potvrda o prihodima nisu potrebni.', '["Provjerite termin na gcfb.org/get-help ili (866) 453-2637", "Dođite automobilom ili pješke", "Preuzmite besplatne svježe namirnice"]'),
  ('gleaners-eastside-mobile-pantry-detroit', 'bn', 'এই সপ্তাহের ড্রাইভ-আপ প্যান্ট্রি — গ্লিনার্স ডেট্রয়েট', 'ডেট্রয়েটে সাপ্তাহিক বিনামূল্যে তাজা খাবার বিতরণ — নিবন্ধন বা পরিচয়পত্র লাগবে না।', 'কোনো পরিচয়পত্র বা আয়ের প্রমাণ লাগবে না।', '["gcfb.org/get-help বা (866) 453-2637 এ সময় নিশ্চিত করুন", "হেঁটে বা গাড়িতে গিয়ে পৌঁছান", "বিনামূল্যে তাজা খাবার নিন"]'),

  ('dearborn-library-weekly-esl-circle', 'en', 'Weekly Drop-In ESL & Newcomer Welcome Circle (Dearborn)', 'Free weekly beginner English conversation circle and local resource help desk at Henry Ford Centennial Library.', 'No library card or ID required to drop in.', '["Check this week''s room time at dearbornlibrary.org or (313) 943-2330", "Walk in to 16301 Michigan Ave, Dearborn", "Practice English and connect with Arabic/English welcome volunteers"]'),
  ('dearborn-library-weekly-esl-circle', 'ar', 'حلقة محادثة إنجليزية أسبوعية مجانية للقادمين الجدد (ديربورن)', 'جلسة أسبوعية مجانية لتعلم المحادثة بالإنجليزية وتوجيه القادمين الجدد في مكتبة ديربورن.', 'لا يلزم بطاقة مكتبة أو هوية للحضور.', '["تحقق من موعد هذا الأسبوع عبر dearbornlibrary.org أو (313) 943-2330", "احضر مباشرة إلى 16301 Michigan Ave في ديربورن", "تدرّب على الإنجليزية وتواصل مع متطوعين بالعربية والإنجليزية"]'),
  ('dearborn-library-weekly-esl-circle', 'es', 'Círculo Semanal Gratuito de Inglés (ESL) en Dearborn', 'Sesión semanal gratuita de conversación en inglés para principiantes y orientación local en la Biblioteca de Dearborn.', 'No se necesita tarjeta de biblioteca ni identificación.', '["Confirme el horario en dearbornlibrary.org o al (313) 943-2330", "Acuda a 16301 Michigan Ave, Dearborn", "Practique inglés gratis con voluntarios locales"]'),
  ('dearborn-library-weekly-esl-circle', 'bs', 'Sedmični besplatni ESL čas konverzacije (Dearborn)', 'Besplatni sedmični susret za učenje engleskog jezika i podršku novim stanovnicima u biblioteci Dearborn.', 'Članska karta i dokumenti nisu potrebni.', '["Provjerite termin na dearbornlibrary.org ili (313) 943-2330", "Dođite na 16301 Michigan Ave, Dearborn", "Vježbajte engleski uz lokalne volontere"]'),
  ('dearborn-library-weekly-esl-circle', 'bn', 'সাপ্তাহিক বিনামূল্যে ইংরেজি কথোপকথন ক্লাস (ডিয়ারবর্ন)', 'ডিয়ারবর্ন লাইব্রেরিতে নতুনদের জন্য সাপ্তাহিক বিনামূল্যে ইংরেজি অনুশীলন ও সহায়তা ডেস্ক।', 'লাইব্রেরি কার্ড বা পরিচয়পত্র লাগবে না।', '["dearbornlibrary.org বা (313) 943-2330 এ সময় দেখুন", "16301 Michigan Ave, Dearborn এ সরাসরি আসুন", "স্বেচ্ছাসেবকদের সাথে ইংরেজি অনুশীলন করুন"]')
) as t(slug, lang, title, plain_summary, what_to_bring, steps)
  on r.slug = t.slug
on conflict (resource_id, lang) do nothing;

-- 4. Upgrade approve_submission() to carry pop-up event dates & social source_type atomically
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
  v_source_type := case
    when v_sub.source_channel in ('instagram_caption', 'facebook_post', 'whatsapp_flyer', 'bluesky_feed', 'meta_partner_api') then 'social_flyer'
    when v_sub.input_type = 'municipal_url' then 'municipal'
    when v_sub.input_type in ('social_post', 'flyer_image') then 'social_flyer'
    else 'nonprofit_site'
  end;

  insert into public.resources (
    slug, org_name, category, address, city, county, state, lat, lng,
    phone, website_url, source_url, source_type, hours_summary,
    is_free, no_id_required, walk_in, languages_spoken,
    is_event, event_starts_at, event_ends_at,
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
    v_sub.is_event,
    v_sub.event_starts_at,
    v_sub.event_ends_at,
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
  values (v_res_id, (select auth.uid()), 'approved', 'Approved atomically from submission #' || v_sub.id::text || ' (' || v_sub.source_channel || ')');

  return v_res_id;
end;
$$;

-- 5. Upgrade get_hub_bundle() to auto-exclude expired pop-up events & include social feed transparency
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
          'is_event', r.is_event,
          'event_starts_at', r.event_starts_at,
          'event_ends_at', r.event_ends_at,
          'status', r.status,
          'last_verified_at', r.last_verified_at
        )
        order by r.is_event desc, r.id asc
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
    ), '[]'::jsonb)
  );
$$;

-- 6. Verifier Freshness Radar RPC (surfaces resident flags, >30d stale listings, and active pop-up events)
create or replace function public.get_verifier_freshness_radar()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
begin
  if not private.is_verifier() then
    raise exception 'Only authorized verifiers can inspect the freshness radar' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'flagged', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'resource_id', r.id,
          'org_name', r.org_name,
          'city', r.city,
          'last_verified_at', r.last_verified_at,
          'flag_count', f.flag_count,
          'latest_note', f.latest_note,
          'latest_flagged_at', f.latest_flagged_at
        )
        order by f.latest_flagged_at desc
      )
      from public.resources r
      join (
        select
          vl.resource_id,
          count(*)::int as flag_count,
          max(vl.created_at) as latest_flagged_at,
          (array_agg(vl.note order by vl.created_at desc))[1] as latest_note
        from public.verification_logs vl
        where vl.action = 'flagged_outdated'
        group by vl.resource_id
      ) f on f.resource_id = r.id
      where f.latest_flagged_at > r.last_verified_at
    ), '[]'::jsonb),
    'stale', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'resource_id', r.id,
          'org_name', r.org_name,
          'city', r.city,
          'county', r.county,
          'last_verified_at', r.last_verified_at
        )
        order by r.last_verified_at asc
      )
      from public.resources r
      where r.status = 'verified'
        and r.last_verified_at < now() - interval '30 days'
    ), '[]'::jsonb),
    'upcoming_events', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'resource_id', r.id,
          'org_name', r.org_name,
          'city', r.city,
          'event_starts_at', r.event_starts_at,
          'event_ends_at', r.event_ends_at
        )
        order by r.event_ends_at asc nulls last
      )
      from public.resources r
      where r.status = 'verified'
        and r.is_event = true
        and (r.event_ends_at is null or r.event_ends_at > now())
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.get_verifier_freshness_radar() from public, anon;
grant execute on function public.get_verifier_freshness_radar() to authenticated;
