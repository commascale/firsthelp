-- Migration #7: Private volunteer & translator sign-ups + 5 additional upcoming Metro Detroit pop-up calendar events

-- 1. Private Volunteer & Translator Sign-Ups (strict least-privilege PII protection via RLS)
create table if not exists public.volunteer_signups (
  id bigint generated always as identity primary key,
  user_id text default auth.uid(),
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  email text not null check (char_length(trim(email)) between 5 and 200 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text check (phone is null or char_length(phone) <= 40),
  roles text[] not null default array['flyer_spotter']::text[] check (coalesce(array_length(roles, 1), 0) >= 1),
  languages text[] not null default array['en']::text[] check (coalesce(array_length(languages, 1), 0) >= 1),
  counties text[] not null default array['Wayne']::text[] check (coalesce(array_length(counties, 1), 0) >= 1),
  cities text not null default '' check (char_length(cities) <= 200),
  availability text not null default 'flexible' check (availability in ('weekdays', 'evenings', 'weekends', 'flexible')),
  resource_id bigint references public.resources(id) on delete set null,
  notes text not null default '' check (char_length(notes) <= 600),
  status text not null default 'new' check (status in ('new', 'contacted', 'active', 'archived')),
  created_at timestamptz not null default now()
);

create index if not exists volunteer_signups_user_id_idx
  on public.volunteer_signups (user_id);

create index if not exists volunteer_signups_resource_id_idx
  on public.volunteer_signups (resource_id);

create index if not exists volunteer_signups_status_created_idx
  on public.volunteer_signups (status, created_at desc);

alter table public.volunteer_signups enable row level security;

-- Anon can submit a volunteer signup (write-only dropbox: zero SELECT/UPDATE/DELETE access to PII)
create policy "volunteer_signups_anon_insert" on public.volunteer_signups
  for insert to anon
  with check (
    user_id is null
    and status = 'new'
    and char_length(trim(full_name)) >= 2
    and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and coalesce(array_length(roles, 1), 0) >= 1
  );

create policy "volunteer_signups_auth_insert" on public.volunteer_signups
  for insert to authenticated
  with check (
    (user_id is null or user_id = (select auth.uid()))
    and status = 'new'
    and char_length(trim(full_name)) >= 2
    and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and coalesce(array_length(roles, 1), 0) >= 1
  );

-- Only the volunteer themselves (when signed in) or an admin-approved verifier can read volunteer PII
create policy "volunteer_signups_auth_select" on public.volunteer_signups
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_verifier()
  );

create policy "volunteer_signups_verifier_update" on public.volunteer_signups
  for update to authenticated
  using (private.is_verifier())
  with check (private.is_verifier());

create policy "volunteer_signups_auth_delete" on public.volunteer_signups
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_verifier()
  );

grant insert on public.volunteer_signups to anon;
grant select, insert, update, delete on public.volunteer_signups to authenticated;

-- 2. Seed 5 additional upcoming Metro Detroit pop-up events (Wayne, Oakland, Macomb) across all 5 languages
insert into public.resources (
  slug, org_name, category, address, city, county, state, lat, lng, phone, website_url, source_url, source_type,
  hours_summary, is_free, no_id_required, walk_in, languages_spoken, is_event, event_starts_at, event_ends_at, status, last_verified_at
) values
  (
    'hamtramck-halal-produce-saturday-popup',
    'Hamtramck Neighborhood Pantry — Saturday Fresh & Halal Produce Drive',
    'food',
    '9500 Joseph Campau Ave, Hamtramck, MI 48212',
    'Hamtramck', 'Wayne', 'MI', 42.3935, -83.0562,
    '(866) 453-2637', 'https://www.gcfb.org/', 'https://www.gcfb.org/get-help/', 'social_flyer',
    'Sat 10:00 AM – 1:00 PM · Fresh produce & pantry staples, no ID needed',
    true, true, true, array['en', 'ar', 'bn', 'bs'],
    true, now() + interval '2 days', now() + interval '35 days', 'verified', now()
  ),
  (
    'warren-free-narcan-peer-walkin-popup',
    'FAN Macomb — Free Narcan & Peer Recovery Walk-In Clinic',
    'addiction',
    '27690 Van Dyke Ave, Warren, MI 48093',
    'Warren', 'Macomb', 'MI', 42.4959, -83.0281,
    '(833) 202-4673', 'https://www.familiesagainstnarcotics.org/', 'https://www.familiesagainstnarcotics.org/', 'social_flyer',
    'Thu 2:00 PM – 6:00 PM · Free Narcan kits, fentanyl strips & recovery coaching',
    true, true, true, array['en', 'ar', 'bs'],
    true, now() + interval '4 days', now() + interval '40 days', 'verified', now()
  ),
  (
    'pontiac-warming-utility-clinic-popup',
    'Oakland County Community Action — Winter Utility & Warming Aid Pop-Up',
    'housing',
    '196 Cesar E. Chavez Ave, Pontiac, MI 48342',
    'Pontiac', 'Oakland', 'MI', 42.6412, -83.2974,
    '(248) 209-2600', 'https://www.olhsa.org/', 'https://www.olhsa.org/', 'county',
    'Wed 11:00 AM – 3:00 PM · Heating shutoff relief, warming kits & shelter intake',
    true, true, true, array['en', 'es'],
    true, now() + interval '5 days', now() + interval '38 days', 'verified', now()
  ),
  (
    'sterling-heights-free-tenant-legal-popup',
    'Lakeshore Legal Aid — Free Macomb Eviction & Benefits Help Desk',
    'legal',
    '40255 Dodge Park Rd, Sterling Heights, MI 48313',
    'Sterling Heights', 'Macomb', 'MI', 42.5877, -83.0056,
    '(888) 783-8190', 'https://lakeshorelegalaid.org/', 'https://lakeshorelegalaid.org/', 'nonprofit_site',
    'Tue 1:00 PM – 4:30 PM · Free housing, eviction defense & public benefits attorneys',
    true, true, true, array['en', 'ar', 'es', 'bs'],
    true, now() + interval '6 days', now() + interval '42 days', 'verified', now()
  ),
  (
    'southwest-detroit-bilingual-health-popup',
    'CHASS Center — Bilingual Family Health & Vaccine Pop-Up Clinic',
    'health',
    '5635 W Fort St, Detroit, MI 48209',
    'Detroit', 'Wayne', 'MI', 42.3132, -83.1008,
    '(313) 849-3920', 'https://chasscenter.org/', 'https://chasscenter.org/', 'nonprofit_site',
    'Fri 9:00 AM – 2:00 PM · Free blood pressure, pediatric vaccines & uninsured care',
    true, true, true, array['en', 'es', 'ar'],
    true, now() + interval '7 days', now() + interval '45 days', 'verified', now()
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
  ('hamtramck-halal-produce-saturday-popup', 'en', 'Saturday Fresh & Halal Produce Drive (Hamtramck)', 'Community walk-up and drive-up grocery distribution serving Hamtramck and North Detroit families with zero ID requirement.', 'Reusable bags or empty trunk. No ID or income proof required.', '["Arrive between 10:00 AM and 1:00 PM on Saturday", "Arabic, Bengali, Bosnian, and English volunteers greet arrivals", "Take home fresh produce and dry pantry staples for your household"]'),
  ('hamtramck-halal-produce-saturday-popup', 'ar', 'توزيع خضار وطعام حلال مجاني يوم السبت (هامترامك)', 'توزيع مجاني للخضار الطازجة والمواد الغذائية للأسر في هامترامك وشمال ديترويت دون اشتراط هوية.', 'أحضر أكياساً أو أفرغ صندوق السيارة. لا حاجة لهوية.', '["احضر يوم السبت بين 10:00 صباحاً و1:00 ظهراً", "يتواجد متطوعون يتحدثون العربية والبنغالية والبوسنية والإنجليزية", "استلم سلة خضار ومواد غذائية مجانية لأسرتك"]'),
  ('hamtramck-halal-produce-saturday-popup', 'es', 'Entrega Gratuita de Frutas y Alimentos el Sábado (Hamtramck)', 'Distribución comunitaria a pie o en auto para familias de Hamtramck y el norte de Detroit sin identificación.', 'Bolsas reutilizables o espacio en el auto. Sin identificación.', '["Llegue el sábado entre las 10:00 AM y la 1:00 PM", "Voluntarios multilingües le ayudarán al llegar", "Lleve frutas, verduras y alimentos básicos gratis"]'),
  ('hamtramck-halal-produce-saturday-popup', 'bs', 'Subotnja besplatna podjela svježe i halal hrane (Hamtramck)', 'Besplatna podjela svježeg povrća i namirnica u Hamtramcku bez dokumenata.', 'Ponesite kese ili oslobodite gepek. Dokumenti nisu potrebni.', '["Dođite u subotu između 10:00 i 13:00", "Volonteri govore bosanski, arapski, bengalski i engleski", "Preuzmite svježe namirnice za svoju porodicu"]'),
  ('hamtramck-halal-produce-saturday-popup', 'bn', 'শনিবারের বিনামূল্যে তাজা ও হালাল খাবার বিতরণ (হ্যামট্র্যামক)', 'হ্যামট্র্যামক ও উত্তর ডেট্রয়েটের পরিবারের জন্য পরিচয়পত্র ছাড়াই বিনামূল্যে বাজার বিতরণ।', 'ব্যাগ আনুন বা গাড়ির ট্রাঙ্ক খালি রাখুন। পরিচয়পত্র লাগবে না।', '["শনিবার সকাল ১০টা থেকে দুপুর ১টার মধ্যে আসুন", "বাংলা, আরবি, বসনীয় ও ইংরেজিভাষী স্বেচ্ছাসেবক থাকবেন", "বিনামূল্যে তাজা সবজি ও শুকনো খাবার সংগ্রহ করুন"]'),

  ('warren-free-narcan-peer-walkin-popup', 'en', 'Free Narcan & Peer Recovery Walk-In (Warren)', 'Judgment-free Macomb pop-up offering free Narcan nasal spray kits, test strips, and immediate peer recovery navigation.', 'Nothing required — completely anonymous walk-in.', '["Walk in Thursday between 2:00 PM and 6:00 PM on Van Dyke Ave", "Pick up free Narcan kits with 2-minute training", "Optional confidential connection to detox or outpatient care"]'),
  ('warren-free-narcan-peer-walkin-popup', 'ar', 'عيادة ناركان ودعم التعافي المجانية المباشرة (وارن)', 'جلسة مفتوحة ومجانية في مقاطعة ماكومب للحصول على بخاخ ناركان ودعم التعافي بسرية تامة.', 'لا يلزم أي مستند — حضور مباشر ومجهول بالكامل.', '["احضر يوم الخميس بين 2:00 ظهراً و6:00 مساءً في Van Dyke Ave", "استلم عبوات ناركان مجانية مع شرح سريع", "إمكانية الربط السري الفوري ببرامج التعافي عند الرغبة"]'),
  ('warren-free-narcan-peer-walkin-popup', 'es', 'Clínica Gratuita de Narcan y Apoyo de Recuperación (Warren)', 'Jornada sin cita en Macomb con kits gratuitos de Narcan, tiras de prueba y apoyo confidencial.', 'No se necesita nada — entrada anónima y gratuita.', '["Acuda el jueves de 2:00 PM a 6:00 PM en Van Dyke Ave", "Reciba kits gratuitos de Narcan con breve capacitación", "Conexión confidencial opcional con tratamiento"]'),
  ('warren-free-narcan-peer-walkin-popup', 'bs', 'Besplatni Narcan i podrška za oporavak bez najave (Warren)', 'Otvoreni termin u okrugu Macomb za besplatne Narcan komplete i povjerljivu podršku.', 'Ništa nije potrebno — potpuno anoniman dolazak.', '["Dođite u četvrtak od 14:00 do 18:00 na Van Dyke Ave", "Preuzmite besplatni Narcan uz kratko uputstvo", "Po želji dobijte povjerljivu uputu za liječenje"]'),
  ('warren-free-narcan-peer-walkin-popup', 'bn', 'বিনামূল্যে নারকান ও রিকভারি ওয়াক-ইন ক্লিনিক (ওয়ারেন)', 'ম্যাকম্ব কাউন্টিতে বিনামূল্যে নারকান কিট ও গোপনীয় রিকভারি সহায়তা।', 'কোনো কাগজপত্র লাগবে না — সম্পূর্ণ গোপনীয়।', '["বৃহস্পতিবার দুপুর ২টা থেকে সন্ধ্যা ৬টার মধ্যে Van Dyke Ave-এ আসুন", "বিনামূল্যে নারকান কিট ও ২ মিনিটের প্রশিক্ষণ নিন", "চাইলে গোপনে চিকিৎসা সহায়তায় যুক্ত হন"]'),

  ('pontiac-warming-utility-clinic-popup', 'en', 'Winter Heating, Utility Relief & Warming Pop-Up (Pontiac)', 'Walk-in Oakland County help desk for emergency DTE/Consumers shutoff notices, winter coats, and warm shelter referrals.', 'Bring a utility bill or shutoff notice if you have one; walk-ins still welcome without paperwork.', '["Visit 196 Cesar E. Chavez Ave on Wednesday 11:00 AM – 3:00 PM", "Meet an emergency energy & housing navigator", "Get same-day shutoff relief forms or warming-center transport"]'),
  ('pontiac-warming-utility-clinic-popup', 'ar', 'مساعدة فواتير التدفئة والمأوى الشتوي (بونتياك)', 'مكتب مساعدة مباشر في مقاطعة أوكلاند لمنع قطع الكهرباء والغاز وتوفير ملابس شتوية ومأوى.', 'أحضر فاتورة الكهرباء أو إشعار القطع إن وجد؛ الحضور مرحب به دون أوراق أيضاً.', '["تفضل إلى 196 Cesar E. Chavez Ave يوم الأربعاء 11:00 صباحاً – 3:00 عصراً", "تحدث مع منسق مساعدات الطاقة والسكن", "احصل على دعم منع القطع أو الإحالة لمركز التدفئة في نفس اليوم"]'),
  ('pontiac-warming-utility-clinic-popup', 'es', 'Ayuda de Calefacción, Servicios y Refugio Invernal (Pontiac)', 'Mesa de ayuda sin cita en el condado de Oakland para evitar cortes de luz/gas y acceder a refugio.', 'Traiga su factura o aviso de corte si lo tiene; también se atiende sin papeles.', '["Acuda el miércoles de 11:00 AM a 3:00 PM a 196 Cesar E. Chavez Ave", "Hable con un asesor de energía y vivienda", "Reciba apoyo contra cortes o traslado a refugio el mismo día"]'),
  ('pontiac-warming-utility-clinic-popup', 'bs', 'Pomoć za grijanje, račune i zimsko sklonište (Pontiac)', 'Otvorena pomoć u okrugu Oakland za račune za grijanje, sprječavanje isključenja i zimsko sklonište.', 'Ponesite račun ili opomenu ako imate; možete doći i bez papira.', '["Dođite u srijedu od 11:00 do 15:00 na 196 Cesar E. Chavez Ave", "Razgovarajte sa savjetnikom za energiju i stanovanje", "Dobijte hitnu pomoć za račune ili sklonište isti dan"]'),
  ('pontiac-warming-utility-clinic-popup', 'bn', 'শীতকালীন হিটিং, বিল সহায়তা ও ওয়ার্মিং পপ-আপ (পন্টিয়াক)', 'ওকল্যান্ড কাউন্টিতে বিদ্যুৎ/গ্যাস সংযোগ বিচ্ছিন্ন হওয়া রোধ ও জরুরি আশ্রয়ের সরাসরি সহায়তা।', 'থাকলে ইউটিলিটি বিল আনুন; কাগজপত্র না থাকলেও সরাসরি আসতে পারেন।', '["বুধবার সকাল ১১টা থেকে দুপুর ৩টার মধ্যে 196 Cesar E. Chavez Ave-এ আসুন", "জরুরি জ্বালানি ও আবাসন সহায়তাকারীর সাথে কথা বলুন", "একই দিনে বিল সহায়তা বা আশ্রয়কেন্দ্রের নির্দেশনা পান"]'),

  ('sterling-heights-free-tenant-legal-popup', 'en', 'Free Eviction Defense & Benefits Legal Clinic (Sterling Heights)', 'Drop-in legal clinic with Lakeshore Legal Aid attorneys helping Macomb residents with eviction notices, SNAP, and Medicaid.', 'Bring any court notice, lease, or benefits letter if available.', '["Drop in Tuesday 1:00 PM – 4:30 PM at 40255 Dodge Park Rd", "Request a free Arabic, Spanish, or Bosnian interpreter at check-in", "Review your eviction or benefits notice directly with a free attorney"]'),
  ('sterling-heights-free-tenant-legal-popup', 'ar', 'عيادة قانونية مجانية لحماية المستأجرين والمساعدات (سترلينغ هايتس)', 'استشارات قانونية مجانية مع محامي Lakeshore Legal Aid لقضايا الإخلاء وبرامج SNAP وMedicaid في ماكومب.', 'أحضر أي إشعار محكمة أو عقد إيجار أو رسالة مساعدات إن توفرت.', '["احضر يوم الثلاثاء 1:00 ظهراً – 4:30 عصراً في 40255 Dodge Park Rd", "اطلب مترجماً فورياً مجانياً عند الاستقبال", "راجع قضية الإخلاء أو المساعدات مباشرة مع محامٍ مجاني"]'),
  ('sterling-heights-free-tenant-legal-popup', 'es', 'Clínica Legal Gratuita de Desalojos y Beneficios (Sterling Heights)', 'Abogados gratuitos de Lakeshore Legal Aid ayudan a residentes de Macomb con avisos de desalojo, SNAP y Medicaid.', 'Traiga cualquier aviso de la corte, contrato o carta de beneficios si los tiene.', '["Acuda el martes de 1:00 PM a 4:30 PM en 40255 Dodge Park Rd", "Solicite un intérprete gratuito en español al registrarse", "Revise su caso directamente con un abogado gratuito"]'),
  ('sterling-heights-free-tenant-legal-popup', 'bs', 'Besplatna pravna klinika za stanare i beneficije (Sterling Heights)', 'Besplatni advokati iz Lakeshore Legal Aid pomažu stanovnicima okruga Macomb kod deložacija, SNAP-a i Medicaida.', 'Ponesite sudski poziv, ugovor o najmu ili pismo za beneficije ako imate.', '["Dođite u utorak od 13:00 do 16:30 na 40255 Dodge Park Rd", "Zatražite besplatnog prevodioca na prijemu", "Pregledajte svoj slučaj direktno sa besplatnim advokatom"]'),
  ('sterling-heights-free-tenant-legal-popup', 'bn', 'বিনামূল্যে উচ্ছেদ প্রতিরোধ ও আইনি সহায়তা ক্লিনিক (স্টার্লিং হাইটস)', 'ম্যাকম্বের বাসিন্দাদের জন্য উচ্ছেদ নোটিশ, SNAP ও Medicaid বিষয়ে বিনামূল্যে আইনজীবীর পরামর্শ।', 'থাকলে কোর্টের নোটিশ, ভাড়ার চুক্তি বা চিঠি সাথে আনুন।', '["মঙ্গলবার দুপুর ১টা থেকে বিকেল ৪:৩০-এর মধ্যে 40255 Dodge Park Rd-এ আসুন", "চেক-ইনে বিনামূল্যে দোভাষী চান", "বিনামূল্যে আইনজীবীর সাথে আপনার নোটিশ পর্যালোচনা করুন"]'),

  ('southwest-detroit-bilingual-health-popup', 'en', 'Bilingual Family Health & Free Vaccine Pop-Up (Southwest Detroit)', 'Walk-in Friday health pop-up providing free screenings, pediatric/adult vaccines, and uninsured primary care navigation.', 'No insurance or ID required for screenings and vaccines.', '["Walk in Friday 9:00 AM – 2:00 PM at 5635 W Fort St, Detroit", "Spanish, Arabic, and English medical staff available", "Receive free screenings and book sliding-scale follow-up care if needed"]'),
  ('southwest-detroit-bilingual-health-popup', 'ar', 'عيادة صحة الأسرة والتطعيم المجانية (جنوب غرب ديترويت)', 'عيادة يوم الجمعة المباشرة للفحوصات المجانية وتطعيمات الأطفال والكبار ورعاية غير المؤمّن عليهم.', 'لا يُشترط تأمين صحي أو هوية للفحوصات والتطعيمات.', '["احضر يوم الجمعة 9:00 صباحاً – 2:00 ظهراً في 5635 W Fort St بديترويت", "يتوفر طاقم طبي يتحدث العربية والإسبانية والإنجليزية", "احصل على فحوصات وتطعيمات مجانية ومتابعة طبية منخفضة التكلفة"]'),
  ('southwest-detroit-bilingual-health-popup', 'es', 'Clínica Bilingüe Gratuita de Salud y Vacunas (Suroeste de Detroit)', 'Jornada de viernes sin cita con chequeos gratuitos, vacunas para niños y adultos y atención sin seguro médico.', 'No se necesita seguro ni identificación para chequeos y vacunas.', '["Acuda el viernes de 9:00 AM a 2:00 PM en 5635 W Fort St, Detroit", "Personal médico bilingüe en español, árabe e inglés", "Reciba chequeos y vacunas gratis sin cita previa"]'),
  ('southwest-detroit-bilingual-health-popup', 'bs', 'Besplatna porodična zdravstvena i vakcinalna klinika (Detroit)', 'Petkom bez najave: besplatni pregledi, vakcine za djecu i odrasle te pomoć bez osiguranja.', 'Osiguranje i dokumenti nisu potrebni za preglede i vakcine.', '["Dođite u petak od 9:00 do 14:00 na 5635 W Fort St, Detroit", "Osoblje govori engleski, španski i arapski", "Obavite besplatne preglede i dogovorite dalju njegu"]'),
  ('southwest-detroit-bilingual-health-popup', 'bn', 'বিনামূল্যে পারিবারিক স্বাস্থ্য ও টিকা পপ-আপ ক্লিনিক (সাউথওয়েস্ট ডেট্রয়েট)', 'শুক্রবারের সরাসরি ক্লিনিকে বিনামূল্যে স্বাস্থ্য পরীক্ষা, শিশু ও প্রাপ্তবয়স্কদের টিকা এবং বীমা ছাড়া চিকিৎসা সহায়তা।', 'স্বাস্থ্য পরীক্ষা ও টিকার জন্য বীমা বা পরিচয়পত্র লাগবে না।', '["শুক্রবার সকাল ৯টা থেকে দুপুর ২টার মধ্যে 5635 W Fort St, Detroit-এ আসুন", "স্প্যানিশ, আরবি ও ইংরেজিভাষী চিকিৎসাকর্মী থাকবেন", "বিনামূল্যে পরীক্ষা ও টিকা নিন"]')
) as t(slug, lang, title, plain_summary, what_to_bring, steps)
  on r.slug = t.slug
on conflict (resource_id, lang) do nothing;
