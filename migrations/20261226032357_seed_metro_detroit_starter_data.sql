-- Seed verified Metro Detroit / SE Michigan starter data + 5-language cached translations (EN, AR, ES, BS, BN)

insert into public.municipalities (slug, name, county, state, zip_prefixes) values
  ('detroit', 'Detroit', 'Wayne', 'MI', array['482']),
  ('dearborn', 'Dearborn', 'Wayne', 'MI', array['48120', '48124', '48126', '48128']),
  ('hamtramck', 'Hamtramck', 'Wayne', 'MI', array['48212']),
  ('oak-park', 'Oak Park', 'Oakland', 'MI', array['48237']),
  ('pontiac', 'Pontiac', 'Oakland', 'MI', array['48340', '48341', '48342']),
  ('warren', 'Warren', 'Macomb', 'MI', array['48088', '48089', '48091', '48092', '48093']),
  ('clinton-township', 'Clinton Township', 'Macomb', 'MI', array['48035', '48036', '48038'])
on conflict (slug) do nothing;

insert into public.resources (
  slug, org_name, category, address, city, county, state, phone, website_url, source_url, source_type,
  hours_summary, is_free, no_id_required, walk_in, languages_spoken, status, last_verified_at
) values
  (
    'access-dearborn-welcome',
    'ACCESS (Arab Community Center for Economic and Social Services)',
    'newcomer',
    '2651 Saulino Ct, Dearborn, MI 48120',
    'Dearborn',
    'Wayne',
    'MI',
    '(313) 842-7010',
    'https://www.accesscommunity.org/',
    'https://www.accesscommunity.org/social-services',
    'nonprofit_site',
    'Mon–Fri 8:30 AM – 5:00 PM',
    true,
    true,
    true,
    array['en', 'ar', 'es'],
    'verified',
    now()
  ),
  (
    'global-detroit-newcomer',
    'Global Detroit',
    'newcomer',
    '4444 Second Ave, Detroit, MI 48201',
    'Detroit',
    'Wayne',
    'MI',
    '(313) 530-9890',
    'https://globaldetroitmi.org/',
    'https://globaldetroitmi.org/our-work/',
    'nonprofit_site',
    'Mon–Fri 9:00 AM – 5:00 PM (call ahead for navigation clinics)',
    true,
    true,
    false,
    array['en', 'ar', 'es', 'bn'],
    'verified',
    now()
  ),
  (
    'forgotten-harvest-food',
    'Forgotten Harvest — Mobile & Partner Food Pantries',
    'food',
    '15000 W Eight Mile Rd, Oak Park, MI 48237',
    'Oak Park',
    'Oakland',
    'MI',
    '(248) 967-1500',
    'https://www.forgottenharvest.org/',
    'https://www.forgottenharvest.org/find-food/',
    'nonprofit_site',
    'Weekly free food distributions across Wayne, Oakland & Macomb',
    true,
    true,
    true,
    array['en', 'ar', 'es'],
    'verified',
    now()
  ),
  (
    'gleaners-food-bank',
    'Gleaners Community Food Bank of Southeastern Michigan',
    'food',
    '2131 Beaufait St, Detroit, MI 48207',
    'Detroit',
    'Wayne',
    'MI',
    '(866) 453-2637',
    'https://www.gcfb.org/',
    'https://www.gcfb.org/get-help/',
    'nonprofit_site',
    'Drive-up & pantry distributions Mon–Sat; check local site hours',
    true,
    true,
    true,
    array['en', 'ar', 'es', 'bn'],
    'verified',
    now()
  ),
  (
    'detroit-recovery-project',
    'Detroit Recovery Project',
    'addiction',
    '1121 E McNichols Rd, Detroit, MI 48203',
    'Detroit',
    'Wayne',
    'MI',
    '(313) 365-3100',
    'https://www.recovery4detroit.com/',
    'https://www.recovery4detroit.com/',
    'nonprofit_site',
    'Mon–Fri 9:00 AM – 5:00 PM · Free peer recovery & Narcan support',
    true,
    true,
    true,
    array['en', 'es'],
    'verified',
    now()
  ),
  (
    'fan-hope-not-handcuffs-macomb',
    'Families Against Narcotics (FAN) — Hope Not Handcuffs',
    'addiction',
    '18900 15 Mile Rd, Clinton Township, MI 48035',
    'Clinton Township',
    'Macomb',
    'MI',
    '(833) 202-4673',
    'https://www.familiesagainstnarcotics.org/',
    'https://www.familiesagainstnarcotics.org/hopenothandcuffs',
    'nonprofit_site',
    '24/7 hotline & participating local station walk-in treatment placement',
    true,
    true,
    true,
    array['en'],
    'verified',
    now()
  ),
  (
    'cam-detroit-housing',
    'CAM Detroit (Coordinated Assessment Model)',
    'housing',
    'Detroit Housing & Shelter Access Line, Detroit, MI',
    'Detroit',
    'Wayne',
    'MI',
    '(313) 305-0311',
    'https://www.camdetroit.org/',
    'https://www.camdetroit.org/',
    'municipal',
    'Mon–Fri 8:00 AM – 6:00 PM; Sat 9:00 AM – 1:00 PM (Shelter & warming placement)',
    true,
    true,
    false,
    array['en', 'es', 'ar'],
    'verified',
    now()
  ),
  (
    'lakeshore-legal-aid',
    'Lakeshore Legal Aid — Counsel & Advocacy Law Line',
    'legal',
    '2727 Second Ave, Suite 301, Detroit, MI 48201',
    'Detroit',
    'Wayne',
    'MI',
    '(888) 783-8190',
    'https://lakeshorelegalaid.org/',
    'https://lakeshorelegalaid.org/get-help/',
    'nonprofit_site',
    'Mon–Thu 9:00 AM – 3:00 PM · Free eviction, benefits & family legal help',
    true,
    false,
    false,
    array['en', 'ar', 'es', 'bs', 'bn'],
    'verified',
    now()
  )
on conflict (slug) do nothing;

-- Cached 5-language translations (EN, AR, ES, BS, BN) for $0/view multilingual browsing
with r as (select id, slug from public.resources)
insert into public.resource_translations (resource_id, lang, title, plain_summary, what_to_bring, how_to_start_steps)
select r.id, t.lang, t.title, t.plain_summary, t.what_to_bring, t.steps::jsonb
from r
join (
  values
  -- 1. ACCESS Dearborn
  ('access-dearborn-welcome', 'en', 'ACCESS Immigrant & Family Welcome Center', 'Free case management, ESL classes, job help, health clinic navigation, and benefits support in Arabic and English.', 'No ID required for initial welcome intake. Bring any letters or clinic forms you want help reading.', '["Walk in or call (313) 842-7010", "Ask for Newcomer Social Services in your language", "Get matched to ESL, food, or clinic care"]'),
  ('access-dearborn-welcome', 'ar', 'مركز أكسس لاستقبال القادمين الجدد والعائلات', 'دعم مجاني للقادمين الجدد: إدارة الحالات، دروس اللغة الإنجليزية، المساعدة في التوظيف، العيادة الصحية والمساعدات الاجتماعية بالعربية والإنجليزية.', 'لا يُشترط وجود هوية للاستشارة الأولى. أحضر أي رسائل رسمية تحتاج مساعدة في فهمها.', '["تفضل بالحضور مباشرة أو اتصل على 7010-842 (313)", "اطلب قسم الخدمات الاجتماعية بالعربية", "احصل على توجيه مجاني لدروس الإنجليزية أو الرعاية الصحية"]'),
  ('access-dearborn-welcome', 'es', 'ACCESS — Centro de Bienvenida para Familias e Inmigrantes', 'Apoyo gratuito para recién llegados: clases de inglés (ESL), empleo, navegación médica y beneficios públicos.', 'No se necesita identificación para la primera consulta. Traiga cualquier carta o formulario con el que necesite ayuda.', '["Acuda en persona o llame al (313) 842-7010", "Pida orientación para recién llegados", "Reciba conexión gratuita a ESL, alimentos o clínica"]'),
  ('access-dearborn-welcome', 'bs', 'ACCESS — Centar dobrodošlice za pridošlice i porodice', 'Besplatna pomoć za nove stanovnike: kursevi engleskog jezika (ESL), podrška za posao, zdravstvenu zaštitu i socijalne beneficije.', 'Lični dokument nije obavezan za prvi razgovor. Ponesite pisma ili formulare ako vam treba pomoć.', '["Dođite lično ili nazovite (313) 842-7010", "Zatražite socijalnu podršku za nove stanovnike", "Povežite se sa ESL kursevima, hranom ili klinikom"]'),
  ('access-dearborn-welcome', 'bn', 'ACCESS নতুন আগত ও পরিবার সহায়তা কেন্দ্র', 'নতুনদের জন্য বিনামূল্যে সহায়তা: ইংরেজি (ESL) ক্লাস, চাকরির সহায়তা, স্বাস্থ্য ক্লিনিক এবং সরকারি সুবিধার নির্দেশনা।', 'প্রথম পরামর্শের জন্য পরিচয়পত্র বাধ্যতামূলক নয়। কোনো চিঠি বা ফর্ম বুঝতে সাহায্য লাগলে সাথে আনুন।', '["সরাসরি আসুন অথবা (313) 842-7010 নম্বরে কল করুন", "নতুন আগতদের সামাজিক সহায়তা চান", "ইংরেজি ক্লাস, খাদ্য বা ক্লিনিক সহায়তার সাথে যুক্ত হন"]'),

  -- 2. Global Detroit
  ('global-detroit-newcomer', 'en', 'Global Detroit — Newcomer & Immigrant Resource Navigation', 'Connects newcomers in Metro Detroit with ESL, credential recognition, legal referrals, and welcome guides.', 'Nothing required to call or explore guides.', '["Call (313) 530-9890 or open the official site", "Ask for immigrant welcome and career navigation", "Get referred to free local partners in Wayne, Oakland, or Macomb"]'),
  ('global-detroit-newcomer', 'ar', 'غلوبال ديترويت — إرشاد القادمين الجدد', 'يربط القادمين الجدد في ديترويت الكبرى بدروس الإنجليزية، معادلة الشهادات، الإحالات القانونية وأدلة الترحيب.', 'لا يلزم أي مستند للاتصال أو طلب الإرشاد.', '["اتصل على 9890-530 (313) أو زر الموقع الرسمي", "اطلب إرشاد القادمين الجدد والتأهيل المهني", "احصل على إحالة لشركاء محليين مجانيين"]'),
  ('global-detroit-newcomer', 'es', 'Global Detroit — Orientación para Recién Llegados', 'Conecta a inmigrantes en Metro Detroit con clases de inglés, validación de títulos, ayuda legal y guías locales.', 'No necesita documentos para llamar o pedir orientación.', '["Llame al (313) 530-9890 o abra el sitio oficial", "Pida orientación para nuevos residentes", "Reciba referencias gratuitas en Wayne, Oakland o Macomb"]'),
  ('global-detroit-newcomer', 'bs', 'Global Detroit — Vodič i podrška za nove doseljenike', 'Povezuje nove stanovnike u Metro Detroitu sa učenjem engleskog, priznavanjem diploma i pravnim savjetima.', 'Dokumenti nisu potrebni za prvi poziv ili informacije.', '["Nazovite (313) 530-9890 ili otvorite zvaničnu stranicu", "Zatražite smjernice za nove stanovnike", "Dobijte besplatne kontakte lokalnih organizacija"]'),
  ('global-detroit-newcomer', 'bn', 'গ্লোবাল ডেট্রয়েট — নতুন অভিবাসী সহায়তা নির্দেশনা', 'মেট্রো ডেট্রয়েটে নতুনদের ইংরেজি শিক্ষা, ডিগ্রি স্বীকৃতি, আইনি রেফারেল এবং স্থানীয় সহায়তার সাথে যুক্ত করে।', 'কল করতে বা তথ্য জানতে কোনো কাগজপত্র লাগবে না।', '["(313) 530-9890 নম্বরে কল করুন বা ওয়েবসাইট দেখুন", "নতুন অভিবাসী নির্দেশনা চান", "ওয়েন, ওকল্যান্ড বা ম্যাকম্বের বিনামূল্যে সহায়তায় যুক্ত হন"]'),

  -- 3. Forgotten Harvest
  ('forgotten-harvest-food', 'en', 'Forgotten Harvest — Free Fresh Groceries & Mobile Pantries', 'Free fresh produce, dairy, and pantry boxes distributed weekly across Oakland, Wayne, and Macomb counties.', 'No ID or proof of income needed at most mobile sites. Bring reusable bags or clear trunk space.', '["Check the Find Food map on forgottenharvest.org", "Arrive during the weekly distribution window", "Receive free groceries — no registration required"]'),
  ('forgotten-harvest-food', 'ar', 'فورغوتن هارفست — توزيع طعام وخضار مجاني', 'توزيع أسبوعي مجاني للخضروات الطازجة والمواد الغذائية في مقاطعات أوكلاند وواين وماكومب.', 'لا يُشترط تقديم هوية أو إثبات دخل في أغلب المواقع المتنقلة. أحضر أكياساً أو أفرغ صندوق السيارة.', '["افتح خريطة توزيع الطعام على الموقع الرسمي", "احضر في موعد التوزيع الأسبوعي", "استلم سلة غذائية مجانية دون تسجيل مسبق"]'),
  ('forgotten-harvest-food', 'es', 'Forgotten Harvest — Alimentos Frescos y Despensas Móviles Gratis', 'Frutas, verduras y cajas de alimentos gratuitas cada semana en los condados de Oakland, Wayne y Macomb.', 'No se exige identificación ni prueba de ingresos en la mayoría de los puntos móviles. Traiga bolsas o espacio en el maletero.', '["Revise el mapa Find Food en forgottenharvest.org", "Llegue durante el horario semanal de entrega", "Reciba alimentos gratis sin registro previo"]'),
  ('forgotten-harvest-food', 'bs', 'Forgotten Harvest — Besplatna svježa hrana i mobilne ostave', 'Sedmična besplatna podjela svježeg povrća, mliječnih proizvoda i paketa hrane u okruzima Oakland, Wayne i Macomb.', 'Lična karta i potvrda o prihodima nisu potrebni na većini lokacija. Ponesite kese ili oslobodite gepek.', '["Otvorite kartu Find Food na forgottenharvest.org", "Dođite u terminu sedmične podjele", "Preuzmite besplatnu hranu bez registracije"]'),
  ('forgotten-harvest-food', 'bn', 'ফরগটেন হার্ভেস্ট — বিনামূল্যে তাজা খাবার ও মোবাইল প্যান্ট্রি', 'ওকল্যান্ড, ওয়েন ও ম্যাকম্ব কাউন্টিতে প্রতি সপ্তাহে বিনামূল্যে তাজা সবজি, দুগ্ধজাত পণ্য ও শুকনো খাবার বিতরণ।', 'অধিকাংশ মোবাইল কেন্দ্রে পরিচয়পত্র বা আয়ের প্রমাণ লাগে না। ব্যাগ আনুন বা গাড়ির ট্রাঙ্ক খালি রাখুন।', '["forgottenharvest.org এ Find Food ম্যাপ দেখুন", "সাপ্তাহিক বিতরণের সময়ে পৌঁছান", "কোনো নিবন্ধন ছাড়াই বিনামূল্যে খাবার নিন"]'),

  -- 4. Gleaners
  ('gleaners-food-bank', 'en', 'Gleaners — Free Drive-Up & Neighborhood Food Distributions', 'Free nutritious groceries across Southeast Michigan through neighborhood pantries and drive-up sites.', 'No ID or documentation required. Just share your household size when asked.', '["Open gcfb.org/get-help or call (866) 453-2637", "Pick the closest open pantry or drive-up site", "Walk up or drive through for free groceries"]'),
  ('gleaners-food-bank', 'ar', 'غلينرز — بنك الطعام والتوزيع المجاني بالسيارة', 'مواد غذائية مجانية ومغذية في جنوب شرق ميشيغان عبر مخازن الأحياء ونقاط الاستلام من السيارة.', 'لا يُشترط وجود هوية أو أوراق رسمية. يكفي ذكر عدد أفراد الأسرة فقط.', '["افتح gcfb.org/get-help أو اتصل على 2637-453 (866)", "اختر أقرب نقطة توزيع مفتوحة", "استلم المواد الغذائية مجاناً سيراً أو بالسيارة"]'),
  ('gleaners-food-bank', 'es', 'Gleaners — Banco de Alimentos y Entregas en Auto Gratis', 'Alimentos gratuitos y nutritivos en el sureste de Michigan mediante despensas locales y entregas en vehículo.', 'No se requiere identificación ni documentos. Solo indique cuántas personas viven en su hogar.', '["Abra gcfb.org/get-help o llame al (866) 453-2637", "Elija el punto de entrega más cercano", "Pase a pie o en auto por alimentos gratis"]'),
  ('gleaners-food-bank', 'bs', 'Gleaners — Besplatna podjela hrane u zajednici', 'Besplatne i hranjive namirnice širom jugoistočnog Michigana putem lokalnih punktova i drive-up lokacija.', 'Dokumenti nisu potrebni. Dovoljno je reći broj članova domaćinstva.', '["Otvorite gcfb.org/get-help ili nazovite (866) 453-2637", "Odaberite najbliži otvoreni punkt", "Preuzmite hranu pješke ili automobilom"]'),
  ('gleaners-food-bank', 'bn', 'গ্লিনার্স — বিনামূল্যে ড্রাইভ-আপ ও স্থানীয় খাদ্য বিতরণ', 'দক্ষিণ-পূর্ব মিশিগানে স্থানীয় প্যান্ট্রি ও ড্রাইভ-আপ কেন্দ্র থেকে বিনামূল্যে পুষ্টিকর খাবার।', 'কোনো পরিচয়পত্র বা কাগজপত্র লাগবে না। জিজ্ঞেস করলে শুধু পরিবারের সদস্য সংখ্যা বলুন।', '["gcfb.org/get-help দেখুন বা (866) 453-2637 কল করুন", "নিকটতম খোলা কেন্দ্র বেছে নিন", "হেঁটে বা গাড়িতে গিয়ে বিনামূল্যে খাবার সংগ্রহ করুন"]'),

  -- 5. Detroit Recovery Project
  ('detroit-recovery-project', 'en', 'Detroit Recovery Project — Walk-In Peer Recovery & Free Narcan', 'Confidential, judgment-free addiction recovery coaching, free Narcan (naloxone), and detox/treatment referrals.', 'Walk in with no ID, no insurance, and no cost.', '["Walk in to 1121 E McNichols Rd or call (313) 365-3100", "Meet a peer recovery coach privately", "Pick up free Narcan or get connected to detox/treatment"]'),
  ('detroit-recovery-project', 'ar', 'مشروع التعافي في ديترويت — دعم الإدمان وناركان مجاني', 'دعم سري ودون أحكام للتعافي من الإدمان، وتوزيع ناركان مجاني، وإحالات لمراكز العلاج وإزالة السموم.', 'يمكنك الحضور مباشرة دون هوية أو تأمين صحي ومجاناً بالكامل.', '["تفضل إلى 1121 E McNichols Rd أو اتصل على 3100-365 (313)", "تحدث مع مرشد تعافٍ بخصوصية تامة", "احصل على ناركان مجاني أو إحالة سريعة للعلاج"]'),
  ('detroit-recovery-project', 'es', 'Detroit Recovery Project — Apoyo en Adicciones y Narcan Gratis', 'Acompañamiento confidencial y sin juicios para recuperación, Narcan gratuito y referencias a desintoxicación y tratamiento.', 'Puede entrar sin cita, sin identificación, sin seguro y sin costo.', '["Acuda a 1121 E McNichols Rd o llame al (313) 365-3100", "Hable en privado con un guía de recuperación", "Reciba Narcan gratis o conexión rápida a tratamiento"]'),
  ('detroit-recovery-project', 'bs', 'Detroit Recovery Project — Podrška za oporavak od ovisnosti i besplatan Narcan', 'Povjerljiva podrška bez osuđivanja, savjetovanje za oporavak, besplatan Narcan i uputnice za detoksikaciju i liječenje.', 'Možete ući bez lične karte, bez osiguranja i potpuno besplatno.', '["Dođite na 1121 E McNichols Rd ili nazovite (313) 365-3100", "Razgovarajte nasamo sa savjetnikom za oporavak", "Preuzmite besplatan Narcan ili dobijte uputnicu za liječenje"]'),
  ('detroit-recovery-project', 'bn', 'ডেট্রয়েট রিকভারি প্রজেক্ট — আসক্তি থেকে মুক্তি ও বিনামূল্যে নারকান', 'গোপনীয় ও সহানুভূতিশীল আসক্তি নিরাময় পরামর্শ, বিনামূল্যে নারকান এবং ডিটক্স/চিকিৎসায় সংযোগ।', 'পরিচয়পত্র, বীমা বা কোনো ফি ছাড়াই সরাসরি যেতে পারেন।', '["1121 E McNichols Rd এ যান বা (313) 365-3100 কল করুন", "গোপনে একজন রিকভারি কোচের সাথে কথা বলুন", "বিনামূল্যে নারকান নিন বা চিকিৎসায় যুক্ত হন"]'),

  -- 6. FAN Hope Not Handcuffs
  ('fan-hope-not-handcuffs-macomb', 'en', 'FAN Hope Not Handcuffs — 24/7 Addiction Treatment Placement', 'Compassionate volunteers ("Angels") meet you and connect you directly to detox or rehab regardless of insurance.', 'No ID or insurance required to call for help.', '["Call (833) 202-4673 any hour of the day or night", "Ask for a Hope Not Handcuffs Angel", "Get matched directly to a detox or recovery bed"]'),
  ('fan-hope-not-handcuffs-macomb', 'ar', 'مبادرة الأمل لا الأصفاد (FAN) — توصيل فوري لعلاج الإدمان 24/7', 'متطوعون متعاطفون يساعدونك على مدار الساعة للوصول مباشرة إلى علاج الإدمان وإزالة السموم دون شرط التأمين.', 'لا يلزم وجود هوية أو تأمين صحي لطلب المساعدة.', '["اتصل على 4673-202 (833) في أي وقت ليلاً أو نهاراً", "اطلب متطوع مساعدة من Hope Not Handcuffs", "احصل على توصيل مباشر لسرير علاج أو تعافٍ"]'),
  ('fan-hope-not-handcuffs-macomb', 'es', 'FAN Hope Not Handcuffs — Conexión 24/7 a Tratamiento de Adicciones', 'Voluntarios compasivos le acompañan y conectan directamente con desintoxicación o rehabilitación, con o sin seguro.', 'No necesita identificación ni seguro médico para llamar.', '["Llame al (833) 202-4673 a cualquier hora", "Pida apoyo de Hope Not Handcuffs", "Reciba conexión directa a desintoxicación o rehabilitación"]'),
  ('fan-hope-not-handcuffs-macomb', 'bs', 'FAN Hope Not Handcuffs — 24/7 pomoć za ulazak u liječenje ovisnosti', 'Volonteri pružaju podršku 24/7 i direktno vas povezuju sa detoksikacijom ili rehabilitacijom bez obzira na osiguranje.', 'Lični dokument i osiguranje nisu potrebni za poziv.', '["Nazovite (833) 202-4673 u bilo koje doba dana ili noći", "Zatražite volontera programa Hope Not Handcuffs", "Dobijte direktno mjesto za detoksikaciju ili oporavak"]'),
  ('fan-hope-not-handcuffs-macomb', 'bn', 'FAN হোপ নট হ্যান্ডকাফস — ২৪/৭ আসক্তি চিকিৎসার ব্যবস্থা', 'সহানুভূতিশীল স্বেচ্ছাসেবকেরা বীমা ছাড়াই সরাসরি ডিটক্স বা পুনর্বাসন কেন্দ্রে ভর্তিতে সাহায্য করেন।', 'সাহায্য চাইতে পরিচয়পত্র বা স্বাস্থ্য বীমা লাগবে না।', '["দিন-রাত যেকোনো সময় (833) 202-4673 নম্বরে কল করুন", "হোপ নট হ্যান্ডকাফস স্বেচ্ছাসেবকের সহায়তা চান", "সরাসরি ডিটক্স বা রিকভারি বেডে যুক্ত হন"]'),

  -- 7. CAM Detroit
  ('cam-detroit-housing', 'en', 'CAM Detroit — Emergency Shelter & Warming Center Access', 'Single entry point for emergency overnight shelter beds, winter warming centers, and homelessness prevention in Detroit, Hamtramck, and Highland Park.', 'No ID required to request emergency shelter intake.', '["Call (313) 305-0311 during intake hours", "Tell the navigator if you need shelter tonight", "Receive an immediate shelter or warming center referral"]'),
  ('cam-detroit-housing', 'ar', 'كام ديترويت — المأوى الطارئ ومراكز التدفئة', 'البوابة الموحدة لطلب مأوى ليلي طارئ ومراكز تدفئة شتوية ومنع التشرد في ديترويت وهامترامك وهايلاند بارك.', 'لا يُشترط تقديم هوية لطلب مأوى طارئ.', '["اتصل على 0311-305 (313) خلال ساعات الاستقبال", "أخبر الموظف أنك بحاجة لمأوى الليلة", "احصل على إحالة فورية لمأوى أو مركز تدفئة"]'),
  ('cam-detroit-housing', 'es', 'CAM Detroit — Refugio de Emergencia y Centros de Calentamiento', 'Punto único de acceso para refugio nocturno de emergencia, centros contra el frío y prevención de desalojo en Detroit, Hamtramck y Highland Park.', 'No necesita identificación para solicitar refugio de emergencia.', '["Llame al (313) 305-0311 en horario de atención", "Indique si necesita refugio esta noche", "Reciba referencia inmediata a refugio o centro de calentamiento"]'),
  ('cam-detroit-housing', 'bs', 'CAM Detroit — Hitno sklonište i centri za zagrijavanje', 'Glavni kontakt za hitna noćna skloništa, zimske centre za zagrijavanje i sprečavanje beskućništva u Detroitu, Hamtramcku i Highland Parku.', 'Lični dokument nije obavezan za zahtjev za hitno sklonište.', '["Nazovite (313) 305-0311 tokom radnog vremena", "Recite da vam treba sklonište večeras", "Dobijte odmah uputnicu za sklonište ili centar za zagrijavanje"]'),
  ('cam-detroit-housing', 'bn', 'CAM ডেট্রয়েট — জরুরি আশ্রয় ও শীতকালীন উষ্ণতা কেন্দ্র', 'ডেট্রয়েট, হ্যামট্রামক ও হাইল্যান্ড পার্কে জরুরি রাতের আশ্রয়, শীতকালীন ওয়ার্মিং সেন্টার এবং গৃহহীনতা প্রতিরোধের মূল কেন্দ্র।', 'জরুরি আশ্রয় চাইতে পরিচয়পত্র লাগবে না।', '["কার্যকালীন সময়ে (313) 305-0311 নম্বরে কল করুন", "আজ রাতে আশ্রয় প্রয়োজন তা জানান", "তাৎক্ষণিকভাবে আশ্রয় বা ওয়ার্মিং সেন্টারে রেফারেল নিন"]'),

  -- 8. Lakeshore Legal Aid
  ('lakeshore-legal-aid', 'en', 'Lakeshore Legal Aid — Free Eviction, Benefits & Family Legal Help', 'Free civil legal advice and representation for low-income residents across Wayne, Oakland, and Macomb counties with free interpreter support.', 'Have any court notice, eviction letter, or benefits letter handy if you have one.', '["Call (888) 783-8190 and ask for a free interpreter in your language", "Describe your housing, utility, or benefits deadline", "Speak with a free legal aid attorney"]'),
  ('lakeshore-legal-aid', 'ar', 'ليكشور للمساعدة القانونية — استشارات مجانية للإخلاء والمساعدات', 'مساعدة وتمثيل قانوني مجاني لقضايا الإخلاء والمساعدات الحكومية والأسرة في واين وأوكلاند وماكومب مع مترجم مجاني.', 'جهّز أي إشعار محكمة أو خطاب إخلاء إن وُجد.', '["اتصل على 8190-783 (888) واطلب مترجماً مجانياً بلغتك", "اذكر موعد المحكمة أو مشكلة السكن أو المساعدات", "تحدث مجاناً مع محامي المساعدة القانونية"]'),
  ('lakeshore-legal-aid', 'es', 'Lakeshore Legal Aid — Ayuda Legal Gratuita en Desalojos y Beneficios', 'Asesoría y representación legal civil gratuita en Wayne, Oakland y Macomb, con intérprete gratuito en su idioma.', 'Tenga a mano cualquier carta del tribunal, aviso de desalojo o carta de beneficios.', '["Llame al (888) 783-8190 y pida intérprete gratis", "Explique su fecha límite de vivienda o beneficios", "Hable con un abogado de ayuda legal gratuita"]'),
  ('lakeshore-legal-aid', 'bs', 'Lakeshore Legal Aid — Besplatna pravna pomoć za stanovanje i beneficije', 'Besplatni pravni savjeti i zastupanje za deložacije, beneficije i porodične predmete u okruzima Wayne, Oakland i Macomb uz besplatnog prevodioca.', 'Pripremite sudski poziv ili pismo o deložaciji ako ga imate.', '["Nazovite (888) 783-8190 i tražite besplatnog prevodioca", "Navedite rok za stanovanje ili socijalnu pomoć", "Razgovarajte sa besplatnim advokatom"]'),
  ('lakeshore-legal-aid', 'bn', 'লেকশোর লিগ্যাল এইড — উচ্ছেদ ও সুবিধার বিনামূল্যে আইনি সহায়তা', 'ওয়েন, ওকল্যান্ড ও ম্যাকম্ব কাউন্টিতে বিনামূল্যে দোভাষীসহ আবাসন উচ্ছেদ, সরকারি সুবিধা ও পারিবারিক আইনি সহায়তা।', 'আদালতের নোটিশ, উচ্ছেদ চিঠি বা সুবিধার কাগজ থাকলে কাছে রাখুন।', '["(888) 783-8190 নম্বরে কল করে বাংলা দোভাষী চান", "আপনার আবাসন বা সুবিধার শেষ তারিখ জানান", "বিনামূল্যে একজন আইনজীবীর সাথে কথা বলুন"]')
) as t(slug, lang, title, plain_summary, what_to_bring, steps)
  on r.slug = t.slug
on conflict (resource_id, lang) do nothing;

-- Guided "Where Do I Start?" Starter Paths (4 paths × 5 languages)
insert into public.starter_paths (slug, category, sort_order) values
  ('new-to-the-country', 'newcomer', 1),
  ('food-this-week', 'food', 2),
  ('addiction-recovery-tonight', 'addiction', 3),
  ('shelter-and-bills', 'housing', 4)
on conflict (slug) do nothing;

with sp as (select id, slug from public.starter_paths)
insert into public.starter_path_translations (starter_path_id, lang, title, subtitle, steps_json)
select sp.id, t.lang, t.title, t.subtitle, t.steps::jsonb
from sp
join (
  values
  ('new-to-the-country', 'en', 'New to the Country', 'Day-1 roadmap: welcome center, free food, ESL, and legal help without needing an ID.', '["Start with ACCESS Dearborn or Global Detroit for free multilingual intake", "Pick up weekly groceries with no ID needed from Forgotten Harvest or Gleaners", "Use Lakeshore Legal Aid with a free interpreter for any housing or benefits paperwork"]'),
  ('new-to-the-country', 'ar', 'جديد في البلاد', 'خريطة اليوم الأول: مركز الترحيب، الطعام المجاني، دروس الإنجليزية والمساعدة القانونية دون اشتراط هوية.', '["ابدأ بمركز أكسس في ديربورن أو غلوبال ديترويت للتوجيه المجاني بلغتك", "احصل على سلة غذائية أسبوعية دون هوية من فورغوتن هارفست أو غلينرز", "تواصل مع ليكشور للمساعدة القانونية مع مترجم مجاني لأي أوراق سكن أو مساعدات"]'),
  ('new-to-the-country', 'es', 'Recién Llegado al País', 'Guía del día 1: centro de bienvenida, alimentos gratis, inglés y ayuda legal sin requerir identificación.', '["Comience en ACCESS Dearborn o Global Detroit para orientación gratuita en su idioma", "Reciba alimentos semanales sin identificación en Forgotten Harvest o Gleaners", "Use Lakeshore Legal Aid con intérprete gratuito para documentos de vivienda o beneficios"]'),
  ('new-to-the-country', 'bs', 'Novi ste u državi', 'Plan za prve dane: centar dobrodošlice, besplatna hrana, engleski jezik i pravna pomoć bez lične karte.', '["Počnite u ACCESS Dearborn ili Global Detroit za besplatnu podršku na vašem jeziku", "Preuzmite sedmičnu hranu bez dokumenata preko Forgotten Harvest ili Gleaners", "Nazovite Lakeshore Legal Aid sa besplatnim prevodiocem za stanovanje ili papire"]'),
  ('new-to-the-country', 'bn', 'এই দেশে নতুন এসেছেন', 'প্রথম দিনের পথনির্দেশ: স্বাগত কেন্দ্র, বিনামূল্যে খাবার, ইংরেজি ক্লাস এবং পরিচয়পত্র ছাড়াই আইনি সাহায্য।', '["আপনার ভাষায় বিনামূল্যে সহায়তার জন্য ACCESS Dearborn বা Global Detroit থেকে শুরু করুন", "পরিচয়পত্র ছাড়াই Forgotten Harvest বা Gleaners থেকে সাপ্তাহিক খাবার নিন", "আবাসন বা কাগজপত্রের জন্য বাংলা দোভাষীসহ Lakeshore Legal Aid এ কল করুন"]'),

  ('food-this-week', 'en', 'Free Food This Week', 'No-ID neighborhood pantries and drive-up fresh grocery distributions.', '["Check Forgotten Harvest mobile sites across Oakland, Wayne, and Macomb", "Use Gleaners drive-up and pantry locator — no documentation required", "Bring bags or clear trunk space; no account needed"]'),
  ('food-this-week', 'ar', 'طعام مجاني هذا الأسبوع', 'مخازن غذائية مجانية وتوزيع خضار بالسيارة دون اشتراط هوية.', '["تحقق من نقاط فورغوتن هارفست المتنقلة في أوكلاند وواين وماكومب", "استفد من نقاط غلينرز بالسيارة دون أي أوراق رسمية", "أحضر أكياساً أو أفرغ صندوق السيارة؛ لا يلزم إنشاء حساب"]'),
  ('food-this-week', 'es', 'Alimentos Gratis Esta Semana', 'Despensas locales y entregas en auto sin exigir identificación.', '["Revise los puntos móviles de Forgotten Harvest en Oakland, Wayne y Macomb", "Use las entregas en auto de Gleaners — sin documentos requeridos", "Traiga bolsas o espacio en el auto; no necesita cuenta"]'),
  ('food-this-week', 'bs', 'Besplatna hrana ove sedmice', 'Lokalne ostave i drive-up podjela svježe hrane bez dokumenata.', '["Provjerite mobilne lokacije Forgotten Harvest u okruzima Oakland, Wayne i Macomb", "Koristite Gleaners drive-up punktove — dokumenti nisu potrebni", "Ponesite kese ili oslobodite gepek; registracija nije potrebna"]'),
  ('food-this-week', 'bn', 'এই সপ্তাহে বিনামূল্যে খাবার', 'পরিচয়পত্র ছাড়াই স্থানীয় প্যান্ট্রি ও ড্রাইভ-আপ তাজা খাবার বিতরণ।', '["ওকল্যান্ড, ওয়েন ও ম্যাকম্বে Forgotten Harvest এর মোবাইল কেন্দ্র দেখুন", "কোনো কাগজপত্র ছাড়াই Gleaners এর ড্রাইভ-আপ কেন্দ্র ব্যবহার করুন", "ব্যাগ আনুন বা গাড়ির ট্রাঙ্ক খালি রাখুন; কোনো অ্যাকাউন্ট লাগবে না"]'),

  ('addiction-recovery-tonight', 'en', 'Addiction & Recovery Support', 'Judgment-free peer support, free Narcan, and 24/7 detox placement.', '["In an overdose emergency, call 911 immediately", "Call FAN Hope Not Handcuffs at (833) 202-4673 any time, 24/7", "Walk in to Detroit Recovery Project for free Narcan and peer coaching"]'),
  ('addiction-recovery-tonight', 'ar', 'دعم التعافي من الإدمان', 'دعم سري دون أحكام، ناركان مجاني، وتوصيل لعلاج الإدمان 24/7.', '["في حالة طوارئ الجرعة الزائدة اتصل بـ 911 فوراً", "اتصل بـ Hope Not Handcuffs على 4673-202 (833) على مدار الساعة", "تفضل مباشرة إلى مشروع التعافي في ديترويت للحصول على ناركان مجاني"]'),
  ('addiction-recovery-tonight', 'es', 'Apoyo en Adicciones y Recuperación', 'Ayuda confidencial sin juicios, Narcan gratis y conexión 24/7 a tratamiento.', '["En caso de sobredosis, llame al 911 de inmediato", "Llame a FAN Hope Not Handcuffs al (833) 202-4673 las 24 horas", "Acuda a Detroit Recovery Project por Narcan gratis y apoyo entre pares"]'),
  ('addiction-recovery-tonight', 'bs', 'Podrška za oporavak od ovisnosti', 'Povjerljiva pomoć bez osuđivanja, besplatan Narcan i 24/7 detoksikacija.', '["U hitnom slučaju predoziranja odmah nazovite 911", "Nazovite FAN Hope Not Handcuffs na (833) 202-4673 u bilo koje doba", "Dođite u Detroit Recovery Project po besplatan Narcan i podršku"]'),
  ('addiction-recovery-tonight', 'bn', 'আসক্তি ও নিরাময় সহায়তা', 'গোপনীয় সহায়তা, বিনামূল্যে নারকান এবং ২৪/৭ চিকিৎসার ব্যবস্থা।', '["ওভারডোজ জরুরি অবস্থায় এখনই 911 এ কল করুন", "যেকোনো সময় FAN Hope Not Handcuffs এ কল করুন: (833) 202-4673", "বিনামূল্যে নারকান ও পরামর্শের জন্য Detroit Recovery Project এ যান"]'),

  ('shelter-and-bills', 'en', 'Shelter, Warming & Eviction Help', 'Overnight beds, winter warming centers, and free eviction defense.', '["Call CAM Detroit at (313) 305-0311 if you need shelter tonight", "Call Lakeshore Legal Aid at (888) 783-8190 immediately if you received an eviction notice", "If you are unsafe right now, call 911 or the 24/7 Domestic Violence Hotline at 1-800-799-7233"]'),
  ('shelter-and-bills', 'ar', 'المأوى والتدفئة والمساعدة ضد الإخلاء', 'أسرّة مأوى ليلي ومراكز تدفئة ودفاع قانوني مجاني ضد الإخلاء.', '["اتصل بـ CAM ديترويت على 0311-305 (313) إذا كنت بحاجة لمأوى الليلة", "اتصل بليكشور للمساعدة القانونية على 8190-783 (888) فوراً عند استلام إشعار إخلاء", "إذا كنت في خطر الآن اتصل بـ 911 أو خط العنف الأسري 7233-799-800-1"]'),
  ('shelter-and-bills', 'es', 'Refugio, Calentamiento y Defensa ante Desalojo', 'Camas de emergencia, centros contra el frío y ayuda legal gratuita.', '["Llame a CAM Detroit al (313) 305-0311 si necesita refugio esta noche", "Llame a Lakeshore Legal Aid al (888) 783-8190 si recibió un aviso de desalojo", "Si corre peligro ahora, llame al 911 o al 1-800-799-7233"]'),
  ('shelter-and-bills', 'bs', 'Sklonište, zagrijavanje i zaštita od deložacije', 'Noćna skloništa, zimski centri i besplatna pravna odbrana.', '["Nazovite CAM Detroit na (313) 305-0311 ako trebate sklonište večeras", "Odmah nazovite Lakeshore Legal Aid na (888) 783-8190 ako imate pismo o deložaciji", "Ako niste sigurni, nazovite 911 ili liniju 1-800-799-7233"]'),
  ('shelter-and-bills', 'bn', 'আশ্রয়, শীতকালীন কেন্দ্র ও উচ্ছেদ সহায়তা', 'রাতের আশ্রয়, ওয়ার্মিং সেন্টার এবং বিনামূল্যে উচ্ছেদ আইনি সহায়তা।', '["আজ রাতে আশ্রয় প্রয়োজন হলে CAM Detroit এ কল করুন: (313) 305-0311", "উচ্ছেদ নোটিশ পেলে সাথে সাথে Lakeshore Legal Aid এ কল করুন: (888) 783-8190", "এখনই অনিরাপদ বোধ করলে 911 বা 1-800-799-7233 নম্বরে কল করুন"]')
) as t(slug, lang, title, subtitle, steps)
  on sp.slug = t.slug
on conflict (starter_path_id, lang) do nothing;
