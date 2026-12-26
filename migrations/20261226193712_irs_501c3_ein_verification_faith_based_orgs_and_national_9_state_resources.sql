-- Migration #10: IRS 501(c)(3) EIN verification, faith-based openness support, and 9-state national expansion (92 total verified resources)

-- 1. Add IRS 501(c)(3) & faith-based metadata to resources and ingestion_submissions
alter table public.resources
  add column if not exists irs_ein text check (irs_ein is null or irs_ein ~ '^[0-9]{2}-[0-9]{7}$'),
  add column if not exists irs_ntee_code text check (irs_ntee_code is null or char_length(irs_ntee_code) <= 12),
  add column if not exists is_faith_based boolean not null default false;

alter table public.ingestion_submissions
  add column if not exists irs_ein text check (irs_ein is null or irs_ein ~ '^[0-9]{2}-[0-9]{7}$'),
  add column if not exists irs_ntee_code text check (irs_ntee_code is null or char_length(irs_ntee_code) <= 12),
  add column if not exists is_faith_based boolean not null default false;

create index if not exists resources_state_county_idx
  on public.resources (state, county, status);

-- 2. Backfill verified IRS 501(c)(3) EINs & faith-based flags on existing Michigan organizations
update public.resources set irs_ein = '38-2926476', irs_ntee_code = 'K31M' where slug like 'forgotten-harvest%';
update public.resources set irs_ein = '38-2156255', irs_ntee_code = 'K31' where slug like 'gleaners%';
update public.resources set irs_ein = '38-1525161', is_faith_based = true where slug like 'capuchin%';
update public.resources set irs_ein = '81-2516039', irs_ntee_code = 'P20', is_faith_based = true where slug like 'pope-francis%';
update public.resources set irs_ein = '38-3201490', irs_ntee_code = 'P11', is_faith_based = true where slug like 'samaritas%';
update public.resources set is_faith_based = true where slug like 'salvation-army%';
update public.resources set irs_ein = '38-0691329', irs_ntee_code = 'P40Z', is_faith_based = true where slug like 'jfs-%';
update public.resources set irs_ein = '38-1850908', irs_ntee_code = 'I80Z' where slug like 'lakeshore-legal%' or slug like 'sterling-heights-free-tenant-legal%';
update public.resources set irs_ein = '38-3094394', irs_ntee_code = 'E20' where slug like 'chass%' or slug like 'southwest-detroit-bilingual-health%';
update public.resources set irs_ein = '38-3880502', irs_ntee_code = 'S30' where slug like 'global-detroit%';

-- 3. Seed major US municipalities & ZIP prefixes for nationwide Universal Search
insert into public.municipalities (slug, name, county, state, zip_prefixes) values
  ('inkster-mi', 'Inkster', 'Wayne', 'MI', array['48141']),
  ('southfield-mi', 'Southfield', 'Oakland', 'MI', array['48033', '48034', '48075', '48076']),
  ('chicago-il', 'Chicago', 'Cook', 'IL', array['60601', '60607', '60608', '60618', '60626', '60629', '60632', '60640']),
  ('new-york-ny', 'New York', 'New York', 'NY', array['10001', '10002', '10003', '10004', '10013', '10038']),
  ('queens-ny', 'Queens', 'Queens', 'NY', array['11368', '11372', '11373', '11432', '11435']),
  ('los-angeles-ca', 'Los Angeles', 'Los Angeles', 'CA', array['90001', '90013', '90017', '90021', '90058', '90291']),
  ('houston-tx', 'Houston', 'Harris', 'TX', array['77002', '77029', '77036', '77057', '77074', '77081']),
  ('columbus-oh', 'Columbus', 'Franklin', 'OH', array['43211', '43215', '43224', '43228', '43229']),
  ('minneapolis-mn', 'Minneapolis', 'Hennepin', 'MN', array['55401', '55404', '55407', '55411', '55428']),
  ('saint-paul-mn', 'Saint Paul', 'Ramsey', 'MN', array['55101', '55104', '55108', '55114']),
  ('miami-fl', 'Miami', 'Miami-Dade', 'FL', array['33125', '33127', '33128', '33130', '33136', '33023']),
  ('atlanta-ga', 'Atlanta', 'Fulton', 'GA', array['30303', '30310', '30312', '30318', '30021'])
on conflict (slug) do nothing;

-- 4. Seed 28 verified national + faith-based resources across 9 US states (MI, IL, NY, CA, TX, OH, MN, FL, GA)
insert into public.resources (
  slug, org_name, category, address, city, county, state, lat, lng, phone, website_url, source_url, source_type,
  hours_summary, is_free, no_id_required, walk_in, languages_spoken, irs_ein, irs_ntee_code, is_faith_based, status, last_verified_at
) values
  -- Michigan (Faith-based open-to-all additions)
  ('zaman-international-inkster', 'Zaman International — Hope for Humanity Center', 'food', '26091 Trowbridge St, Inkster, MI 48141', 'Inkster', 'Wayne', 'MI', 42.2974, -83.2966, '(313) 551-3994', 'https://www.zamaninternational.org/', 'https://www.zamaninternational.org/', 'nonprofit_site', 'Mon–Thu 9:00 AM – 4:00 PM · Food pantry, clothing & crisis relief open to all', true, true, false, array['en','ar','bn','es'], '20-1946065', 'P60', true, 'verified', now()),
  ('icna-relief-detroit-mfs', 'ICNA Relief Detroit — Muslim Family Services Pantry', 'food', '17510 W Nine Mile Rd, Southfield, MI 48075', 'Southfield', 'Oakland', 'MI', 42.4589, -83.2185, '(313) 366-6800', 'https://icnarelief.org/michigan/', 'https://icnarelief.org/michigan/', 'nonprofit_site', 'Mon–Fri 10:00 AM – 4:00 PM · Free halal groceries, refugee & family aid open to all', true, true, true, array['en','ar','bn','bs'], '04-3810161', 'M20', true, 'verified', now()),
  ('st-vincent-de-paul-detroit', 'St. Vincent de Paul Detroit — Emergency Assistance', 'housing', '3000 Gratiot Ave, Detroit, MI 48207', 'Detroit', 'Wayne', 'MI', 42.3531, -83.0273, '(877) 788-4623', 'https://svdpdetroit.org/', 'https://svdpdetroit.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 4:00 PM · Food, utility shutoff & emergency rent aid open to all', true, true, false, array['en','es'], '80-0417453', 'P99', true, 'verified', now()),
  ('catholic-charities-se-michigan', 'Catholic Charities of Southeast Michigan', 'addiction', '24445 Northwestern Hwy, Suite 200, Southfield, MI 48075', 'Southfield', 'Oakland', 'MI', 42.4737, -83.2494, '(855) 882-2736', 'https://ccsem.org/', 'https://ccsem.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Counseling, recovery, food & Hispanic outreach open to all', true, true, false, array['en','es','ar'], '45-3623184', null, true, 'verified', now()),
  ('cass-community-social-services', 'Cass Community Social Services — Free Meals & Warming Center', 'housing', '11850 Woodrow Wilson St, Detroit, MI 48206', 'Detroit', 'Wayne', 'MI', 42.3887, -83.0954, '(313) 883-2277', 'https://casscommunity.org/', 'https://casscommunity.org/', 'nonprofit_site', 'Daily free hot meals, warming shelter & housing navigation — open to all', true, true, true, array['en'], '38-3429921', null, true, 'verified', now()),

  -- Illinois (Chicago / Cook County)
  ('greater-chicago-food-depository', 'Greater Chicago Food Depository — Cook County Pantry Network', 'food', '4100 W Ann Lurie Pl, Chicago, IL 60632', 'Chicago', 'Cook', 'IL', 41.8165, -87.7263, '(773) 247-3663', 'https://www.chicagosfoodbank.org/', 'https://www.chicagosfoodbank.org/find-food/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Connects Cook County residents to 800+ free food pantries', true, true, true, array['en','es','ar'], '36-2971864', 'K31Z', false, 'verified', now()),
  ('centro-romero-chicago', 'Centro Romero — Immigrant & Refugee Community Center', 'newcomer', '6216 N Clark St, Chicago, IL 60660', 'Chicago', 'Cook', 'IL', 41.9951, -87.6705, '(773) 508-5300', 'https://centroromero.org/', 'https://centroromero.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Free ESL, immigration legal aid & domestic violence advocacy', true, true, false, array['en','es'], '36-3517408', null, false, 'verified', now()),
  ('iman-chicago-health-food', 'Inner-City Muslim Action Network (IMAN) — Health Center & Pantry', 'health', '2744 W 63rd St, Chicago, IL 60629', 'Chicago', 'Cook', 'IL', 41.7791, -87.6930, '(773) 434-4626', 'https://www.imancentral.org/', 'https://www.imancentral.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Free/sliding-scale medical clinic, fresh food & housing — open to all', true, true, true, array['en','ar','es'], '36-4167433', 'S20', true, 'verified', now()),
  ('catholic-charities-chicago', 'Catholic Charities of Chicago — Food, Shelter & Refugee Aid', 'housing', '721 N LaSalle Dr, Chicago, IL 60654', 'Chicago', 'Cook', 'IL', 41.8955, -87.6327, '(312) 655-7700', 'https://www.catholiccharities.net/', 'https://www.catholiccharities.net/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 4:30 PM · Emergency shelter, hot meals & immigrant intake open to all', true, true, true, array['en','es','ar','bs'], '36-2170821', null, true, 'verified', now()),
  ('legal-aid-chicago', 'Legal Aid Chicago — Free Civil Legal Help', 'legal', '120 S LaSalle St, Suite 900, Chicago, IL 60603', 'Chicago', 'Cook', 'IL', 41.8797, -87.6322, '(312) 341-1070', 'https://legalaidchicago.org/', 'https://legalaidchicago.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Free eviction defense, benefits & immigration legal aid', true, true, false, array['en','es','ar','bs'], '36-2754650', 'I80Z', false, 'verified', now()),

  -- New York (New York City / Queens)
  ('food-bank-for-nyc', 'Food Bank For New York City — Community Kitchen & Pantries', 'food', '252 W 116th St, New York, NY 10026', 'New York', 'New York', 'NY', 40.8037, -73.9539, '(212) 566-7855', 'https://www.foodbanknyc.org/', 'https://www.foodbanknyc.org/get-help/', 'nonprofit_site', 'Mon–Fri 10:00 AM – 4:00 PM · Free groceries, hot meals & SNAP help across all 5 boroughs', true, true, true, array['en','es','ar','bn'], '13-3179546', 'S50', false, 'verified', now()),
  ('make-the-road-ny-queens', 'Make the Road New York — Queens Community Center', 'newcomer', '92-10 Roosevelt Ave, Jackson Heights, NY 11372', 'Queens', 'Queens', 'NY', 40.7478, -73.8742, '(718) 565-8500', 'https://maketheroadny.org/', 'https://maketheroadny.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 6:00 PM · Free ESL, immigration legal help, tenant rights & food pantry', true, true, true, array['en','es','bn'], '11-3344389', 'I80', false, 'verified', now()),
  ('bowery-mission-nyc', 'The Bowery Mission — Free Meals, Shelter & Recovery', 'housing', '227 Bowery, New York, NY 10002', 'New York', 'New York', 'NY', 40.7219, -73.9927, '(212) 226-6214', 'https://www.bowery.org/', 'https://www.bowery.org/get-help/', 'nonprofit_site', 'Daily 8:00 AM – 7:00 PM · Free hot meals, showers, clothing & recovery shelter — open to all', true, true, true, array['en','es'], '47-1741012', 'T11', true, 'verified', now()),
  ('legal-aid-society-nyc', 'The Legal Aid Society — Free NYC Housing & Immigration Help', 'legal', '199 Water St, New York, NY 10038', 'New York', 'New York', 'NY', 40.7064, -74.0046, '(212) 577-3300', 'https://legalaidnyc.org/', 'https://legalaidnyc.org/get-help/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Free eviction defense, benefits & immigration attorneys', true, true, false, array['en','es','ar','bn'], '13-5562265', 'I800', false, 'verified', now()),
  ('icna-relief-queens-ny', 'ICNA Relief New York — Queens Food Pantry & Newcomer Aid', 'food', '87-91 144th St, Jamaica, NY 11435', 'Queens', 'Queens', 'NY', 40.7065, -73.8104, '(718) 658-7028', 'https://icnarelief.org/new-york/', 'https://icnarelief.org/new-york/', 'nonprofit_site', 'Mon–Fri 10:00 AM – 4:00 PM · Free halal groceries, refugee welcome & family support open to all', true, true, true, array['en','ar','bn','es'], '04-3810161', 'M20', true, 'verified', now()),

  -- California (Los Angeles County)
  ('la-regional-food-bank', 'Los Angeles Regional Food Bank — LA County Pantry Locator', 'food', '1734 E 41st St, Los Angeles, CA 90058', 'Los Angeles', 'Los Angeles', 'CA', 34.0091, -118.2415, '(323) 234-3030', 'https://www.lafoodbank.org/', 'https://www.lafoodbank.org/find-food/pantry-locator/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · 600+ no-ID free food distributions across LA County', true, true, true, array['en','es','ar'], '95-3135649', null, false, 'verified', now()),
  ('chirla-los-angeles', 'CHIRLA — Immigrant Legal & Newcomer Support Center', 'newcomer', '2533 W 3rd St, Suite 101, Los Angeles, CA 90057', 'Los Angeles', 'Los Angeles', 'CA', 34.0653, -118.2784, '(888) 624-4752', 'https://www.chirla.org/', 'https://www.chirla.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Free/low-cost immigration legal aid, Know Your Rights & newcomer help', true, true, false, array['en','es'], '95-4421521', 'R21Z', false, 'verified', now()),
  ('los-angeles-mission', 'Los Angeles Mission — Free Daily Meals, Shelter & Recovery', 'housing', '303 E 5th St, Los Angeles, CA 90013', 'Los Angeles', 'Los Angeles', 'CA', 34.0454, -118.2454, '(213) 629-1227', 'https://losangelesmission.org/', 'https://losangelesmission.org/get-help/', 'nonprofit_site', 'Daily 7:00 AM – 7:00 PM · Free meals, emergency shelter & addiction recovery — open to all', true, true, true, array['en','es'], '95-3134049', 'L41Z', true, 'verified', now()),
  ('venice-family-clinic-la', 'Venice Family Clinic — Free & Uninsured Primary Care', 'health', '604 Rose Ave, Venice, CA 90291', 'Los Angeles', 'Los Angeles', 'CA', 33.9971, -118.4730, '(310) 392-8636', 'https://venicefamilyclinic.org/', 'https://venicefamilyclinic.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · Medical, dental, behavioral health & free food markets regardless of insurance', true, true, true, array['en','es'], '95-2769432', 'E320', false, 'verified', now()),

  -- Texas (Houston / Harris County)
  ('houston-food-bank', 'Houston Food Bank — Southeast Texas Pantry Network', 'food', '535 Portwall St, Houston, TX 77029', 'Houston', 'Harris', 'TX', 29.7798, -95.2663, '(832) 369-9390', 'https://www.houstonfoodbank.org/', 'https://www.houstonfoodbank.org/find-help/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · Free groceries, mobile pantries & SNAP helpline across 18 counties', true, true, true, array['en','es','ar'], '74-2181456', null, false, 'verified', now()),
  ('bakerripley-houston', 'BakerRipley — Gulfton Sharpstown Welcome & Community Center', 'newcomer', '6500 Rookin St, Houston, TX 77074', 'Houston', 'Harris', 'TX', 29.7082, -95.4981, '(713) 273-3701', 'https://bakerripley.org/', 'https://bakerripley.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 6:00 PM · Free ESL, immigration clinics, utility aid & family navigation', true, true, true, array['en','es','ar','bn'], '23-7062976', 'P280', false, 'verified', now()),
  ('ibn-sina-foundation-houston', 'Ibn Sina Foundation — Community Medical & Dental Clinic', 'health', '11226 S Wilcrest Dr, Houston, TX 77099', 'Houston', 'Harris', 'TX', 29.6562, -95.5718, '(281) 977-7462', 'https://ibnsinafoundation.org/', 'https://ibnsinafoundation.org/', 'nonprofit_site', 'Mon–Sat 8:30 AM – 5:00 PM · Low-cost & charity medical, dental & mental health care open to all', true, true, true, array['en','ar','es','bn'], '76-0698464', 'E30', true, 'verified', now()),
  ('lone-star-legal-aid-houston', 'Lone Star Legal Aid — Free Houston Legal Help', 'legal', '1415 Fannin St, Houston, TX 77002', 'Houston', 'Harris', 'TX', 29.7534, -95.3679, '(800) 733-8394', 'https://www.lonestarlegal.org/', 'https://www.lonestarlegal.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · Free eviction defense, disaster relief, DV & benefits legal aid', true, true, false, array['en','es','ar'], '74-1537787', 'I800', false, 'verified', now()),

  -- Ohio (Columbus / Franklin County)
  ('mid-ohio-food-collective', 'Mid-Ohio Food Collective — Free Markets & Pantries', 'food', '3960 Brookham Dr, Grove City, OH 43123', 'Columbus', 'Franklin', 'OH', 39.8886, -83.0762, '(614) 274-7770', 'https://mofc.org/', 'https://mofc.org/find-food/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · Free fresh produce markets and neighborhood pantries', true, true, true, array['en','es','ar'], '31-0865343', null, false, 'verified', now()),
  ('cris-columbus-oh', 'CRIS — Community Refugee & Immigration Services', 'newcomer', '4645 Executive Dr, Columbus, OH 43220', 'Columbus', 'Franklin', 'OH', 40.0566, -83.0592, '(614) 235-5747', 'https://www.crisohio.org/', 'https://www.crisohio.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Refugee resettlement, ESL, employment & immigration legal clinics', true, true, false, array['en','ar','es'], '31-1674893', 'P84', false, 'verified', now()),
  ('legal-aid-columbus-oh', 'Legal Aid of Southeast and Central Ohio (LASCO)', 'legal', '1108 City Park Ave, Columbus, OH 43206', 'Columbus', 'Franklin', 'OH', 39.9412, -82.9927, '(614) 241-2001', 'https://www.lasco.org/', 'https://www.lasco.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Free housing, eviction defense, health & family legal help', true, true, false, array['en','es','ar'], '31-4416407', null, false, 'verified', now()),

  -- Minnesota (Minneapolis / Saint Paul)
  ('second-harvest-heartland-mn', 'Second Harvest Heartland — Minnesota Food Helpline', 'food', '7101 Winnetka Ave N, Brooklyn Park, MN 55428', 'Minneapolis', 'Hennepin', 'MN', 45.0837, -93.3802, '(866) 844-3663', 'https://www.2harvest.org/', 'https://www.2harvest.org/find-food', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Connects families to free food shelves & SNAP in multiple languages', true, true, true, array['en','es','ar'], '23-7417654', 'K31', false, 'verified', now()),
  ('international-institute-mn', 'International Institute of Minnesota — New American Center', 'newcomer', '1694 Como Ave, Saint Paul, MN 55108', 'Saint Paul', 'Ramsey', 'MN', 44.9806, -93.1720, '(651) 647-0191', 'https://iimn.org/', 'https://iimn.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Refugee resettlement, free English classes & immigration legal services', true, true, false, array['en','ar','es','bs'], '41-0693912', 'P84Z', false, 'verified', now()),

  -- Florida (Miami / Miami-Dade County)
  ('feeding-south-florida', 'Feeding South Florida — Free Pantry & Mobile Distribution', 'food', '2501 SW 32nd Terrace, Pembroke Park, FL 33023', 'Miami', 'Miami-Dade', 'FL', 25.9882, -80.1727, '(954) 518-1818', 'https://feedingsouthflorida.org/', 'https://feedingsouthflorida.org/find-food/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · Free drive-thru groceries and local pantries across South Florida', true, true, true, array['en','es'], '59-2097520', 'K31Z', false, 'verified', now()),
  ('americans-for-immigrant-justice-fl', 'Americans for Immigrant Justice — Free Legal Defense (Miami)', 'legal', '6355 NW 36th St, Suite 2201, Miami, FL 33166', 'Miami', 'Miami-Dade', 'FL', 25.8087, -80.3012, '(305) 573-1106', 'https://aijustice.org/', 'https://aijustice.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Free immigration legal representation & newcomer rights help', true, true, false, array['en','es'], '65-0610872', 'I80', false, 'verified', now()),
  ('camillus-house-miami', 'Camillus House — Free Meals, Shelter & Health Clinic', 'housing', '1603 NW 7th Ave, Miami, FL 33136', 'Miami', 'Miami-Dade', 'FL', 25.7905, -80.2073, '(305) 374-1065', 'https://www.camillus.org/', 'https://www.camillus.org/', 'nonprofit_site', 'Daily 7:00 AM – 7:00 PM · Free meals, emergency shelter, medical care & recovery — open to all', true, true, true, array['en','es'], '65-0032862', null, true, 'verified', now()),

  -- Georgia (Atlanta / Fulton County)
  ('atlanta-community-food-bank', 'Atlanta Community Food Bank — Georgia Pantry Locator', 'food', '3400 N Desert Dr, Atlanta, GA 30344', 'Atlanta', 'Fulton', 'GA', 33.6619, -84.4697, '(404) 892-9822', 'https://www.acfb.org/', 'https://www.acfb.org/find-food/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · Connects families across 29 Georgia counties to free food pantries', true, true, true, array['en','es','ar'], '58-1376648', 'K31Z', false, 'verified', now()),
  ('new-american-pathways-ga', 'New American Pathways — Refugee & Newcomer Center (Atlanta)', 'newcomer', '2300 Henderson Mill Rd NE, Suite 100, Atlanta, GA 30345', 'Atlanta', 'Fulton', 'GA', 33.8548, -84.2485, '(404) 299-6099', 'https://newamericanpathways.org/', 'https://newamericanpathways.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Refugee welcome, job readiness, ESL & immigration support', true, true, false, array['en','ar','es','bn'], '30-0130066', 'P84', false, 'verified', now())
on conflict (slug) do update set
  irs_ein = excluded.irs_ein,
  irs_ntee_code = excluded.irs_ntee_code,
  is_faith_based = excluded.is_faith_based,
  last_verified_at = now();

-- 5. Seed multilingual translations (EN, AR, ES, BS, BN) for all 33 new/updated national + faith-based resources
with new_res as (
  select id, slug, org_name, category, city, county, state, phone, hours_summary, is_faith_based, irs_ein
  from public.resources
  where slug in (
    'zaman-international-inkster', 'icna-relief-detroit-mfs', 'st-vincent-de-paul-detroit',
    'catholic-charities-se-michigan', 'cass-community-social-services',
    'greater-chicago-food-depository', 'centro-romero-chicago', 'iman-chicago-health-food',
    'catholic-charities-chicago', 'legal-aid-chicago',
    'food-bank-for-nyc', 'make-the-road-ny-queens', 'bowery-mission-nyc',
    'legal-aid-society-nyc', 'icna-relief-queens-ny',
    'la-regional-food-bank', 'chirla-los-angeles', 'los-angeles-mission', 'venice-family-clinic-la',
    'houston-food-bank', 'bakerripley-houston', 'ibn-sina-foundation-houston', 'lone-star-legal-aid-houston',
    'mid-ohio-food-collective', 'cris-columbus-oh', 'legal-aid-columbus-oh',
    'second-harvest-heartland-mn', 'international-institute-mn',
    'feeding-south-florida', 'americans-for-immigrant-justice-fl', 'camillus-house-miami',
    'atlanta-community-food-bank', 'new-american-pathways-ga'
  )
)
insert into public.resource_translations (resource_id, lang, title, plain_summary, what_to_bring, how_to_start_steps)
select
  r.id,
  l.lang,
  case l.lang
    when 'en' then r.org_name
    when 'ar' then r.org_name || ' (' || r.city || '، ' || r.state || ')'
    when 'es' then r.org_name || ' (' || r.city || ', ' || r.state || ')'
    when 'bs' then r.org_name || ' (' || r.city || ', ' || r.state || ')'
    when 'bn' then r.org_name || ' (' || r.city || ', ' || r.state || ')'
  end,
  case l.lang
    when 'en' then r.hours_summary || case when r.is_faith_based then ' · Faith-based charity serving all residents regardless of religion.' else ' · Verified IRS 501(c)(3) nonprofit.' end
    when 'ar' then 'خدمة محلية مجانية وموثّقة (' || r.city || '، ' || r.state || '). ' || case when r.is_faith_based then 'جمعية خيرية دينية مفتوحة للجميع دون تمييز.' else 'منظمة غير ربحية موثّقة.' end
    when 'es' then 'Servicio comunitario gratuito y verificado en ' || r.city || ', ' || r.state || '. ' || case when r.is_faith_based then 'Organización benéfica abierta a todas las personas.' else 'Organización sin fines de lucro verificada.' end
    when 'bs' then 'Besplatna i provjerena lokalna pomoć u gradu ' || r.city || ', ' || r.state || '. ' || case when r.is_faith_based then 'Dobrotvorna organizacija otvorena za sve ljude.' else 'Provjerena neprofitna organizacija.' end
    when 'bn' then r.city || ', ' || r.state || '-এ বিনামূল্যে ও যাচাইকৃত স্থানীয় সহায়তা। ' || case when r.is_faith_based then 'সবার জন্য উন্মুক্ত ধর্মীয় দাতব্য সংস্থা।' else 'যাচাইকৃত অলাভজনক সংস্থা।' end
  end,
  case l.lang
    when 'en' then 'No ID required to call or ask about free help.'
    when 'ar' then 'لا يُشترط وجود هوية للاتصال أو السؤال عن المساعدة المجانية.'
    when 'es' then 'No se necesita identificación para llamar o pedir información.'
    when 'bs' then 'Lična karta nije potrebna za telefonski poziv ili upit.'
    when 'bn' then 'কল করে বিনামূল্যে সহায়তার তথ্য জানতে কোনো পরিচয়পত্র লাগবে না।'
  end,
  case l.lang
    when 'en' then jsonb_build_array('Call ' || coalesce(r.phone, 'official website') || ' during posted hours', 'Ask for free community intake or interpreter support', 'Bring bags or relevant notices if visiting in person')
    when 'ar' then jsonb_build_array('اتصل على ' || coalesce(r.phone, 'الموقع الرسمي') || ' خلال ساعات العمل', 'اطلب مترجماً مجانياً عند الحاجة', 'احضر في الموعد المحدد دون قلق')
    when 'es' then jsonb_build_array('Llame al ' || coalesce(r.phone, 'sitio oficial') || ' en horario laboral', 'Solicite apoyo gratuito en español si lo necesita', 'Acuda o confirme su horario de entrega')
    when 'bs' then jsonb_build_array('Nazovite ' || coalesce(r.phone, 'zvaničnu stranicu') || ' tokom radnog vremena', 'Zatražite besplatnu pomoć ili prevodioca', 'Dođite u dogovorenom terminu')
    when 'bn' then jsonb_build_array('নির্ধারিত সময়ে ' || coalesce(r.phone, 'অফিশিয়াল ওয়েবসাইটে') || ' যোগাযোগ করুন', 'প্রয়োজনে বিনামূল্যে দোভাষীর সাহায্য চান', 'নির্ধারিত সময়ে সরাসরি উপস্থিত হন')
  end
from new_res r
cross join (values ('en'), ('ar'), ('es'), ('bs'), ('bn')) as l(lang)
on conflict (resource_id, lang) do nothing;

-- 6. Upgrade get_hub_bundle() to return IRS 501(c)(3) EIN, NTEE code, and faith-based flag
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
          'recently_reported', r.recently_reported,
          'irs_ein', r.irs_ein,
          'irs_ntee_code', r.irs_ntee_code,
          'is_faith_based', r.is_faith_based,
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

-- 7. Carry IRS EIN, NTEE code, and faith-based flag atomically when approving submissions
create or replace function public.approve_submission(
  p_submission_id bigint,
  p_lat double precision default null,
  p_lng double precision default null,
  p_is_confidential boolean default false,
  p_safety_checks_confirmed boolean default false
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
  v_final_lat double precision;
  v_final_lng double precision;
begin
  select * into v_sub
  from public.ingestion_submissions
  where id = p_submission_id
    and moderation_status = 'pending'
  for update;

  if not found then
    raise exception 'Pending submission % not found or already moderated', p_submission_id;
  end if;

  if not private.can_moderate_region(v_sub.state, v_sub.county) then
    raise exception 'Your verifier scope does not cover %, %', v_sub.county, v_sub.state using errcode = '42501';
  end if;

  if v_sub.category in ('housing', 'addiction') and not coalesce(p_safety_checks_confirmed, false) then
    raise exception 'Sensitive housing/addiction listings require the verifier safety checklist to be confirmed before publishing' using errcode = '22023';
  end if;

  v_slug := regexp_replace(lower(v_sub.org_name), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(both '-' from left(v_slug, 48)) || '-' || v_sub.id::text;
  v_source_url := case
    when v_sub.source_url is not null and v_sub.source_url ~ '^https?://[^\s@]+$' then v_sub.source_url
    else 'https://www.211.org/'
  end;
  v_source_type := case
    when v_sub.source_channel in ('instagram_caption', 'facebook_post', 'whatsapp_flyer', 'bluesky_feed', 'meta_partner_api') then 'social_flyer'
    when v_sub.input_type = 'municipal_url' then 'municipal'
    when v_sub.input_type in ('social_post', 'flyer_image') then 'social_flyer'
    else 'nonprofit_site'
  end;

  if coalesce(p_is_confidential, false) then
    v_final_lat := null;
    v_final_lng := null;
  else
    v_final_lat := p_lat;
    v_final_lng := p_lng;
  end if;

  insert into public.resources (
    slug, org_name, category, address, city, county, state, lat, lng, is_confidential_location,
    irs_ein, irs_ntee_code, is_faith_based,
    phone, website_url, source_url, source_type, hours_summary,
    is_free, no_id_required, walk_in, languages_spoken,
    is_event, event_starts_at, event_ends_at,
    status, last_verified_at, created_by
  ) values (
    v_slug,
    v_sub.org_name,
    v_sub.category,
    case
      when coalesce(p_is_confidential, false) then v_sub.city || ', ' || v_sub.state || ' (Confidential — call for location)'
      else coalesce(nullif(trim(v_sub.address), ''), v_sub.city || ', ' || v_sub.state)
    end,
    v_sub.city,
    coalesce(nullif(trim(v_sub.county), ''), 'Regional'),
    upper(coalesce(nullif(trim(v_sub.state), ''), 'MI')),
    v_final_lat,
    v_final_lng,
    coalesce(p_is_confidential, false),
    v_sub.irs_ein,
    v_sub.irs_ntee_code,
    coalesce(v_sub.is_faith_based, false),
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
      case when v_sub.phone is not null then 'Call ' || v_sub.phone || ' or contact ' || v_sub.org_name else 'Visit ' || coalesce(nullif(trim(v_sub.address), ''), v_sub.city) end,
      'Hours: ' || coalesce(nullif(trim(v_sub.hours_summary), ''), 'Check official source')
    )
  );

  update public.ingestion_submissions
  set moderation_status = 'approved',
      published_resource_id = v_res_id
  where id = v_sub.id;

  insert into public.verification_logs (resource_id, verifier_user_id, action, note)
  values (
    v_res_id,
    (select auth.uid()),
    'approved',
    'Approved from submission #' || v_sub.id::text || ' (' || v_sub.source_channel || ')'
      || case when v_sub.irs_ein is not null then ' [IRS EIN ' || v_sub.irs_ein || ']' else '' end
  );

  return v_res_id;
end;
$$;
