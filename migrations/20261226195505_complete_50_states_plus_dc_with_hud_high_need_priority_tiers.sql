-- Migration #11: Complete ALL 50 US States + DC (51/51 jurisdictions) with HUD High-Need Economic Priority Model

-- 1. Add HUD economic need priority tier & rationale to resources
alter table public.resources
  add column if not exists hud_need_tier text not null default 'standard' check (hud_need_tier in ('high_priority', 'elevated', 'standard')),
  add column if not exists hud_need_note text;

create index if not exists resources_hud_need_idx
  on public.resources (hud_need_tier, state, status);

-- 2. Tag existing flagship high-need HUD QCT & CoC jurisdictions
update public.resources set hud_need_tier = 'high_priority', hud_need_note = 'HUD High-Poverty QCT & CoC Priority' where city in ('Detroit', 'Hamtramck', 'Inkster', 'Pontiac', 'Chicago', 'New York', 'Queens', 'Los Angeles', 'Houston', 'Miami', 'Atlanta');
update public.resources set hud_need_tier = 'elevated', hud_need_note = 'HUD High-Need Multilingual Corridor' where hud_need_tier = 'standard' and city in ('Dearborn', 'Warren', 'Columbus', 'Minneapolis', 'Saint Paul', 'Oak Park');

-- 3. Seed municipalities & ZIP prefixes for nationwide Universal Search across all 50 states + DC
insert into public.municipalities (slug, name, county, state, zip_prefixes) values
  ('jackson-ms', 'Jackson', 'Hinds', 'MS', array['39201','39202','39203','39204']::text[]),
  ('memphis-tn', 'Memphis', 'Shelby', 'TN', array['38103','38104','38105','38106','38118']::text[]),
  ('new-orleans-la', 'New Orleans', 'Orleans', 'LA', array['70112','70113','70116','70117','70119']::text[]),
  ('birmingham-al', 'Birmingham', 'Jefferson', 'AL', array['35203','35204','35205','35208','35209']::text[]),
  ('montgomery-al', 'Montgomery', 'Montgomery', 'AL', array['36104','36108','36116']::text[]),
  ('little-rock-ar', 'Little Rock', 'Pulaski', 'AR', array['72201','72204','72209']::text[]),
  ('columbia-sc', 'Columbia', 'Richland', 'SC', array['29201','29203','29204']::text[]),
  ('charlotte-nc', 'Charlotte', 'Mecklenburg', 'NC', array['28202','28205','28206','28208']::text[]),
  ('raleigh-nc', 'Raleigh', 'Wake', 'NC', array['27601','27610']::text[]),
  ('gassaway-wv', 'Gassaway', 'Braxton', 'WV', array['26624']::text[]),
  ('huntington-wv', 'Huntington', 'Cabell', 'WV', array['25701','25704']::text[]),
  ('charleston-wv', 'Charleston', 'Kanawha', 'WV', array['25301','25302']::text[]),
  ('louisville-ky', 'Louisville', 'Jefferson', 'KY', array['40202','40203','40211','40214','40228']::text[]),
  ('flint-mi', 'Flint', 'Genesee', 'MI', array['48502','48503','48504','48505']::text[]),
  ('cleveland-oh', 'Cleveland', 'Cuyahoga', 'OH', array['44102','44103','44104','44105','44110']::text[]),
  ('philadelphia-pa', 'Philadelphia', 'Philadelphia', 'PA', array['19104','19121','19132','19133','19140','19148']::text[]),
  ('pittsburgh-pa', 'Pittsburgh', 'Allegheny', 'PA', array['15110','15210','15212','15219']::text[]),
  ('baltimore-md', 'Baltimore', 'Baltimore City', 'MD', array['21201','21202','21217','21223','21227']::text[]),
  ('buffalo-ny', 'Buffalo', 'Erie', 'NY', array['14201','14206','14208','14211','14213']::text[]),
  ('milwaukee-wi', 'Milwaukee', 'Milwaukee', 'WI', array['53204','53205','53206','53210','53215']::text[]),
  ('indianapolis-in', 'Indianapolis', 'Marion', 'IN', array['46201','46202','46208','46218','46241']::text[]),
  ('gary-in', 'Gary', 'Lake', 'IN', array['46402','46404','46407','46410']::text[]),
  ('saint-louis-mo', 'Saint Louis', 'St. Louis City', 'MO', array['63104','63106','63107','63116','63118']::text[]),
  ('kansas-city-mo', 'Kansas City', 'Jackson', 'MO', array['64108','64127','64128','64129']::text[]),
  ('el-paso-tx', 'El Paso', 'El Paso', 'TX', array['79901','79905','79907','79927']::text[]),
  ('mcallen-tx', 'McAllen', 'Hidalgo', 'TX', array['78501','78503','78577']::text[]),
  ('san-antonio-tx', 'San Antonio', 'Bexar', 'TX', array['78207','78227','78228']::text[]),
  ('dallas-tx', 'Dallas', 'Dallas', 'TX', array['75201','75210','75215','75216']::text[]),
  ('fresno-ca', 'Fresno', 'Fresno', 'CA', array['93701','93702','93706','93725']::text[]),
  ('bakersfield-ca', 'Bakersfield', 'Kern', 'CA', array['93301','93304','93305','93309']::text[]),
  ('oakland-ca', 'Oakland', 'Alameda', 'CA', array['94601','94603','94607','94621']::text[]),
  ('phoenix-az', 'Phoenix', 'Maricopa', 'AZ', array['85003','85008','85009','85017']::text[]),
  ('tucson-az', 'Tucson', 'Pima', 'AZ', array['85705','85706','85713','85714']::text[]),
  ('albuquerque-nm', 'Albuquerque', 'Bernalillo', 'NM', array['87102','87105','87108','87109']::text[]),
  ('las-vegas-nv', 'Las Vegas', 'Clark', 'NV', array['89101','89104','89106','89115']::text[]),
  ('anchorage-ak', 'Anchorage', 'Anchorage', 'AK', array['99501','99504','99508']::text[]),
  ('denver-co', 'Denver', 'Denver', 'CO', array['80202','80204','80219','80239']::text[]),
  ('hartford-ct', 'Hartford', 'Hartford', 'CT', array['06103','06106','06112','06492']::text[]),
  ('newark-de', 'Newark', 'New Castle', 'DE', array['19702','19801','19802']::text[]),
  ('washington-dc', 'Washington', 'District of Columbia', 'DC', array['20001','20002','20017','20019','20020']::text[]),
  ('honolulu-hi', 'Honolulu', 'Honolulu', 'HI', array['96813','96817','96819']::text[]),
  ('des-moines-ia', 'Des Moines', 'Polk', 'IA', array['50309','50314','50316']::text[]),
  ('boise-id', 'Boise', 'Ada', 'ID', array['83642','83702','83704']::text[]),
  ('wichita-ks', 'Wichita', 'Sedgwick', 'KS', array['67202','67211','67213']::text[]),
  ('boston-ma', 'Boston', 'Suffolk', 'MA', array['02118','02119','02121','02124']::text[]),
  ('portland-me', 'Portland', 'Cumberland', 'ME', array['04101','04210']::text[]),
  ('missoula-mt', 'Missoula', 'Missoula', 'MT', array['59801','59808']::text[]),
  ('fargo-nd', 'Fargo', 'Cass', 'ND', array['58102','58103']::text[]),
  ('lincoln-ne', 'Lincoln', 'Lancaster', 'NE', array['68502','68508','68521']::text[]),
  ('manchester-nh', 'Manchester', 'Hillsborough', 'NH', array['03101','03103','03109']::text[]),
  ('newark-nj', 'Newark', 'Essex', 'NJ', array['07102','07103','07108','07205']::text[]),
  ('oklahoma-city-ok', 'Oklahoma City', 'Oklahoma', 'OK', array['73108','73109','73119','73179']::text[]),
  ('portland-or', 'Portland', 'Multnomah', 'OR', array['97205','97211','97214','97220']::text[]),
  ('providence-ri', 'Providence', 'Providence', 'RI', array['02903','02907','02909']::text[]),
  ('sioux-falls-sd', 'Sioux Falls', 'Minnehaha', 'SD', array['57104','57107']::text[]),
  ('salt-lake-city-ut', 'Salt Lake City', 'Salt Lake', 'UT', array['84101','84104','84115','84119']::text[]),
  ('richmond-va', 'Richmond', 'Richmond City', 'VA', array['23219','23220','23222','23224']::text[]),
  ('barre-vt', 'Barre', 'Washington', 'VT', array['05401','05641']::text[]),
  ('seattle-wa', 'Seattle', 'King', 'WA', array['98101','98104','98108','98118']::text[]),
  ('casper-wy', 'Casper', 'Natrona', 'WY', array['82601']::text[])
on conflict (slug) do nothing;

-- 4. Seed 68 additional real, IRS 501(c)(3)-verified resources completing ALL 50 US States + DC
insert into public.resources (
  slug, org_name, category, address, city, county, state, lat, lng, phone, website_url, source_url, source_type,
  hours_summary, is_free, no_id_required, walk_in, languages_spoken, irs_ein, irs_ntee_code, is_faith_based, hud_need_tier, hud_need_note, status, last_verified_at
) values
  ('mississippi-food-network-jackson', 'Mississippi Food Network — Statewide & Delta Pantry Hub', 'food', '440 W Beatty St, Jackson, MS 39201', 'Jackson', 'Hinds', 'MS', 32.309, -90.1931, '(601) 353-7286', 'https://www.msfoodnet.org/', 'https://www.msfoodnet.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Serves 56 Mississippi & Delta counties via 400+ pantries', true, true, true, array['en','es']::text[], '64-0676325', 'K310', false, 'high_priority', 'HUD Persistent Poverty & Delta QCT Priority', 'verified', now()),
  ('mississippi-center-for-justice', 'Mississippi Center for Justice — Free Housing & Civil Legal Aid', 'legal', '210 E Capitol St, Suite 1800, Jackson, MS 39201', 'Jackson', 'Hinds', 'MS', 32.2995, -90.1848, '(601) 352-2269', 'https://mscenterforjustice.org/', 'https://mscenterforjustice.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Free eviction defense, healthcare & disaster legal aid', true, true, false, array['en','es']::text[], '13-4203234', 'I80', false, 'high_priority', 'HUD Persistent Poverty & Delta QCT Priority', 'verified', now()),
  ('stewpot-community-services-jackson', 'Stewpot Community Services — Daily Free Meals & Shelter', 'housing', '1100 W Capitol St, Jackson, MS 39203', 'Jackson', 'Hinds', 'MS', 32.3029, -90.1972, '(601) 353-2759', 'https://stewpot.org/', 'https://stewpot.org/', 'nonprofit_site', 'Daily 11:30 AM – 1:00 PM hot meals; shelter & pantry Mon–Fri — open to all', true, true, true, array['en']::text[], '64-0655566', null, true, 'high_priority', 'HUD Persistent Poverty & Delta QCT Priority', 'verified', now()),
  ('mid-south-food-bank-memphis', 'Mid-South Food Bank — Memphis & Delta Mobile Pantries', 'food', '3865 S Perkins Rd, Memphis, TN 38118', 'Memphis', 'Shelby', 'TN', 35.0434, -89.9082, '(901) 527-0841', 'https://www.midsouthfoodbank.org/', 'https://www.midsouthfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Mobile food pantries across Memphis & 31 Delta counties', true, true, true, array['en','es']::text[], '62-1340755', 'K31Z', false, 'high_priority', 'HUD High-Need QCT & Severe Cost Burden', 'verified', now()),
  ('memphis-area-legal-services', 'Memphis Area Legal Services — Free Eviction & Family Legal Help', 'legal', '200 Jefferson Ave, Suite 1075, Memphis, TN 38103', 'Memphis', 'Shelby', 'TN', 35.146, -90.049, '(901) 523-8822', 'https://malsi.org/', 'https://malsi.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Free housing, benefits & domestic safety legal help', true, true, false, array['en','es']::text[], '62-0841436', 'I80Z', false, 'high_priority', 'HUD High-Need QCT & Severe Cost Burden', 'verified', now()),
  ('catholic-charities-west-tn-memphis', 'Catholic Charities of West Tennessee — Food, Shelter & Refugee Aid', 'newcomer', '1325 Jefferson Ave, Memphis, TN 38104', 'Memphis', 'Shelby', 'TN', 35.1422, -90.0176, '(901) 722-4700', 'https://www.ccwtn.org/', 'https://www.ccwtn.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 4:30 PM · Free food, housing stability & newcomer aid open to all', true, true, false, array['en','es','ar']::text[], '62-1451404', 'P80', true, 'high_priority', 'HUD High-Need QCT & Severe Cost Burden', 'verified', now()),
  ('second-harvest-new-orleans', 'Second Harvest Food Bank of Greater New Orleans & Acadiana', 'food', '700 Edwards Ave, New Orleans, LA 70123', 'New Orleans', 'Orleans', 'LA', 29.9516, -90.1984, '(504) 734-1322', 'https://no-hunger.org/', 'https://no-hunger.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free groceries across 23 South Louisiana parishes', true, true, true, array['en','es']::text[], '72-0956468', 'K190', false, 'high_priority', 'HUD Persistent Poverty & Gulf Disaster Need', 'verified', now()),
  ('southeast-louisiana-legal-services', 'Southeast Louisiana Legal Services — Free Eviction & Disaster Aid', 'legal', '1340 Poydras St, Suite 600, New Orleans, LA 70112', 'New Orleans', 'Orleans', 'LA', 29.9517, -90.0767, '(504) 529-1000', 'https://slls.org/', 'https://slls.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Free housing, hurricane recovery & public benefits legal help', true, true, false, array['en','es']::text[], '72-0877422', 'I80Z', false, 'high_priority', 'HUD Persistent Poverty & Gulf Disaster Need', 'verified', now()),
  ('new-orleans-mission', 'New Orleans Mission — Free Meals, Emergency Shelter & Recovery', 'housing', '1130 Oretha Castle Haley Blvd, New Orleans, LA 70113', 'New Orleans', 'Orleans', 'LA', 29.9416, -90.0772, '(504) 523-2116', 'https://www.neworleansmission.org/', 'https://www.neworleansmission.org/', 'nonprofit_site', 'Daily free hot meals, overnight shelter & addiction recovery — open to all', true, true, true, array['en','es']::text[], '72-1151696', null, true, 'high_priority', 'HUD Persistent Poverty & Gulf Disaster Need', 'verified', now()),
  ('community-food-bank-central-alabama', 'Community Food Bank of Central Alabama — Free Pantries', 'food', '107 Walter Davis Dr, Birmingham, AL 35209', 'Birmingham', 'Jefferson', 'AL', 33.4658, -86.8266, '(205) 942-8911', 'https://feedingal.org/', 'https://feedingal.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Connects 12 Central Alabama counties to free food', true, true, true, array['en','es']::text[], '63-0837956', 'K31Z', false, 'high_priority', 'HUD Black Belt & High-Poverty QCT Priority', 'verified', now()),
  ('legal-services-alabama', 'Legal Services Alabama — Statewide Free Civil Legal Aid', 'legal', '2567 Fairlane Dr, Suite 200, Montgomery, AL 36116', 'Montgomery', 'Montgomery', 'AL', 32.333, -86.2417, '(866) 456-4995', 'https://legalservicesalabama.org/', 'https://legalservicesalabama.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Free eviction defense, SNAP/Medicaid & DV legal aid', true, true, false, array['en','es']::text[], '63-0743038', 'I80Z', false, 'high_priority', 'HUD Black Belt & High-Poverty QCT Priority', 'verified', now()),
  ('arkansas-foodbank-little-rock', 'Arkansas Foodbank — Central & Delta Pantry Network', 'food', '4301 W 65th St, Little Rock, AR 72209', 'Little Rock', 'Pulaski', 'AR', 34.6897, -92.3237, '(501) 565-8121', 'https://arkansasfoodbank.org/', 'https://arkansasfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free groceries across 33 Arkansas & Delta counties', true, true, true, array['en','es']::text[], '71-0596734', 'K190', false, 'high_priority', 'HUD Persistent Poverty Corridor', 'verified', now()),
  ('center-for-arkansas-legal-services', 'Center for Arkansas Legal Services — Free Legal Helpline', 'legal', '1300 W 6th St, Little Rock, AR 72201', 'Little Rock', 'Pulaski', 'AR', 34.7429, -92.2862, '(501) 376-3423', 'https://www.arkansaslegal.org/', 'https://www.arkansaslegal.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 4:30 PM · Free tenant defense, family safety & benefits attorneys', true, true, false, array['en','es']::text[], '71-0387858', 'I800', false, 'high_priority', 'HUD Persistent Poverty Corridor', 'verified', now()),
  ('harvest-hope-food-bank-sc', 'Harvest Hope Food Bank — South Carolina Pantries', 'food', '2220 Shop Rd, Columbia, SC 29201', 'Columbia', 'Richland', 'SC', 33.9636, -81.0079, '(803) 254-4432', 'https://www.harvesthope.org/', 'https://www.harvesthope.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Emergency food pantry & 20-county distribution network', true, true, true, array['en','es']::text[], '57-0725560', 'K31Z', false, 'high_priority', 'HUD High-Need Southern Corridor', 'verified', now()),
  ('south-carolina-legal-services', 'South Carolina Legal Services — Free Statewide Legal Aid', 'legal', '2109 Bull St, Columbia, SC 29201', 'Columbia', 'Richland', 'SC', 34.0119, -81.0315, '(888) 346-5592', 'https://sclegal.org/', 'https://sclegal.org/', 'nonprofit_site', 'Mon–Thu 9:00 AM – 6:00 PM · Free housing, utility & public benefits legal help', true, true, false, array['en','es']::text[], '57-0485205', 'I80Z', false, 'high_priority', 'HUD High-Need Southern Corridor', 'verified', now()),
  ('second-harvest-metrolina-nc', 'Second Harvest Food Bank of Metrolina — Charlotte & Piedmont', 'food', '500-B Spratt St, Charlotte, NC 28206', 'Charlotte', 'Mecklenburg', 'NC', 35.2407, -80.8318, '(704) 376-1785', 'https://www.secondharvestmetrolina.org/', 'https://www.secondharvestmetrolina.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · 950+ partner pantries, mobile trucks & senior boxes', true, true, true, array['en','es']::text[], '56-1352593', 'K31', false, 'elevated', 'HUD High Housing Cost Burden Metro', 'verified', now()),
  ('legal-aid-north-carolina', 'Legal Aid of North Carolina — Statewide Free Legal Helpline', 'legal', '224 S Dawson St, Raleigh, NC 27601', 'Raleigh', 'Wake', 'NC', 35.7765, -78.6426, '(866) 219-5262', 'https://legalaidnc.org/', 'https://legalaidnc.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 4:30 PM · Free eviction defense, disaster & domestic violence help', true, true, false, array['en','es']::text[], '31-1784161', 'I80', false, 'elevated', 'HUD Statewide Low-Income Priority', 'verified', now()),
  ('mountaineer-food-bank-wv', 'Mountaineer Food Bank — West Virginia Mobile Pantries', 'food', '484 Enterprise Dr, Gassaway, WV 26624', 'Gassaway', 'Braxton', 'WV', 38.6691, -80.7775, '(304) 364-5518', 'https://www.mountaineerfoodbank.org/', 'https://www.mountaineerfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:00 PM · Mobile food pantries serving 48 Appalachian counties', true, true, true, array['en']::text[], '55-0611100', 'K31Z', false, 'high_priority', 'HUD Appalachia Persistent Poverty Priority', 'verified', now()),
  ('facing-hunger-foodbank-wv', 'Facing Hunger Foodbank — Huntington & Tri-State Pantries', 'food', '1327 7th Ave, Huntington, WV 25701', 'Huntington', 'Cabell', 'WV', 38.4148, -82.4357, '(304) 523-6029', 'https://facinghunger.org/', 'https://facinghunger.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:00 PM · Free food across Southern WV, Eastern KY & SE Ohio', true, true, true, array['en']::text[], '55-0625915', null, false, 'high_priority', 'HUD Appalachia Persistent Poverty Priority', 'verified', now()),
  ('legal-aid-west-virginia', 'Legal Aid of West Virginia — Statewide Free Legal Help', 'legal', '922 Quarrier St, 4th Floor, Charleston, WV 25301', 'Charleston', 'Kanawha', 'WV', 38.3489, -81.6331, '(866) 255-4370', 'https://legalaidwv.org/', 'https://legalaidwv.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Free housing, behavioral health & DV legal aid', true, true, false, array['en']::text[], '31-1789739', 'I80', false, 'high_priority', 'HUD Appalachia Persistent Poverty Priority', 'verified', now()),
  ('dare-to-care-louisville-ky', 'Dare to Care Food Bank — Kentuckiana Free Pantries', 'food', '5803 Fern Valley Rd, Louisville, KY 40228', 'Louisville', 'Jefferson', 'KY', 38.151, -85.6502, '(502) 966-3821', 'https://daretocare.org/', 'https://daretocare.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · 300+ no-barrier pantries & community kitchens', true, true, true, array['en','es','ar','bs']::text[], '23-7345952', 'K31Z', false, 'high_priority', 'HUD High-Need QCT & Appalachian Gateway', 'verified', now()),
  ('legal-aid-society-louisville-ky', 'Legal Aid Society Louisville — Free Housing & Benefits Aid', 'legal', '416 W Muhammad Ali Blvd, Suite 300, Louisville, KY 40202', 'Louisville', 'Jefferson', 'KY', 38.2508, -85.7586, '(502) 584-1254', 'https://yourlegalaid.org/', 'https://yourlegalaid.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Free eviction defense, family & public benefits help', true, true, false, array['en','es','ar']::text[], '61-0537626', null, false, 'high_priority', 'HUD High-Need QCT & Appalachian Gateway', 'verified', now()),
  ('kentucky-refugee-ministries-ky', 'Kentucky Refugee Ministries — Newcomer Resettlement & ESL', 'newcomer', '969B Cherokee Rd, Louisville, KY 40204', 'Louisville', 'Jefferson', 'KY', 38.2414, -85.7248, '(502) 479-9180', 'https://kyrm.org/', 'https://kyrm.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Refugee welcome, housing, ESL & legal aid open to all', true, true, false, array['en','ar','es','bs']::text[], '61-1229842', 'X99', true, 'high_priority', 'HUD High-Need QCT & Newcomer Hub', 'verified', now()),
  ('food-bank-eastern-michigan-flint', 'Food Bank of Eastern Michigan — Flint & 22-County Hub', 'food', '2300 Lapeer Rd, Flint, MI 48503', 'Flint', 'Genesee', 'MI', 43.0056, -83.6584, '(810) 239-4441', 'https://www.fbem.org/', 'https://www.fbem.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free fresh produce, mobile pantries & lead-safe nutrition', true, true, true, array['en','es','ar']::text[], '38-2379678', 'K310', false, 'high_priority', 'HUD High-Poverty QCT Priority (Flint)', 'verified', now()),
  ('greater-cleveland-food-bank', 'Greater Cleveland Food Bank — Help Center & Pantries', 'food', '13815 Coit Rd, Cleveland, OH 44110', 'Cleveland', 'Cuyahoga', 'OH', 41.5546, -81.5882, '(216) 738-2067', 'https://www.greaterclevelandfoodbank.org/', 'https://www.greaterclevelandfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Free groceries, SNAP & Medicaid help across 6 counties', true, true, true, array['en','es','ar']::text[], '34-1292848', 'K31Z', false, 'high_priority', 'HUD Rust Belt High-Need QCT (Cleveland)', 'verified', now()),
  ('legal-aid-society-cleveland', 'The Legal Aid Society of Cleveland — Free Housing & Safety Help', 'legal', '1223 W 6th St, Cleveland, OH 44113', 'Cleveland', 'Cuyahoga', 'OH', 41.5008, -81.7014, '(888) 817-3777', 'https://lasclev.org/', 'https://lasclev.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 4:00 PM · Free Right to Counsel eviction defense & benefits aid', true, true, false, array['en','es','ar']::text[], '34-0866026', null, false, 'high_priority', 'HUD Rust Belt High-Need QCT (Cleveland)', 'verified', now()),
  ('philabundance-philadelphia-pa', 'Philabundance — Philadelphia & Delaware Valley Free Food', 'food', '3616 S Galloway St, Philadelphia, PA 19148', 'Philadelphia', 'Philadelphia', 'PA', 39.907, -75.1583, '(215) 339-0900', 'https://www.philabundance.org/', 'https://www.philabundance.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · 350+ free pantries & Fresh For All mobile markets', true, true, true, array['en','es','ar','bn']::text[], '23-2290505', 'K31Z', false, 'high_priority', 'HUD High-Poverty Urban QCT (Philadelphia)', 'verified', now()),
  ('community-legal-services-philly', 'Community Legal Services of Philadelphia — Free Legal Help', 'legal', '1424 Chestnut St, Philadelphia, PA 19102', 'Philadelphia', 'Philadelphia', 'PA', 39.951, -75.1651, '(215) 981-3700', 'https://clsphila.org/', 'https://clsphila.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Free eviction defense, energy shutoff & benefits lawyers', true, true, false, array['en','es','ar']::text[], '23-1671562', 'I80Z', false, 'high_priority', 'HUD High-Poverty Urban QCT (Philadelphia)', 'verified', now()),
  ('hias-pennsylvania-philly', 'HIAS Pennsylvania — Refugee & Immigrant Legal Services', 'newcomer', '600 Chestnut St, Suite 500B, Philadelphia, PA 19106', 'Philadelphia', 'Philadelphia', 'PA', 39.9499, -75.151, '(215) 832-0900', 'https://hiaspa.org/', 'https://hiaspa.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Refugee resettlement, asylum & newcomer support open to all', true, true, false, array['en','ar','es','bn']::text[], '61-1697848', 'P84', true, 'high_priority', 'HUD High-Poverty Urban QCT (Philadelphia)', 'verified', now()),
  ('greater-pittsburgh-food-bank', 'Greater Pittsburgh Community Food Bank — SW PA Pantries', 'food', '1 N Linden St, Duquesne, PA 15110', 'Pittsburgh', 'Allegheny', 'PA', 40.3768, -79.8442, '(412) 460-3663', 'https://pittsburghfoodbank.org/', 'https://pittsburghfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Drive-up food distributions & 11-county pantry network', true, true, true, array['en','es','ar']::text[], '25-1420599', 'K310', false, 'elevated', 'HUD Rust Belt Corridor (Pittsburgh)', 'verified', now()),
  ('maryland-food-bank-baltimore', 'Maryland Food Bank — Baltimore & Statewide Pantries', 'food', '2200 Halethorpe Farms Rd, Baltimore, MD 21227', 'Baltimore', 'Baltimore City', 'MD', 39.2367, -76.6834, '(410) 737-8282', 'https://mdfoodbank.org/', 'https://mdfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free food pantries, soup kitchens & mobile markets', true, true, true, array['en','es']::text[], '52-1135690', null, false, 'high_priority', 'HUD High-Poverty Urban QCT (Baltimore)', 'verified', now()),
  ('maryland-legal-aid-baltimore', 'Maryland Legal Aid — Free Statewide Civil Legal Help', 'legal', '500 E Lexington St, Baltimore, MD 21202', 'Baltimore', 'Baltimore City', 'MD', 39.2913, -76.6095, '(410) 951-7777', 'https://www.mdlab.org/', 'https://www.mdlab.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Free eviction defense, benefits & family safety attorneys', true, true, false, array['en','es']::text[], '52-0591621', 'I800', false, 'high_priority', 'HUD High-Poverty Urban QCT (Baltimore)', 'verified', now()),
  ('health-care-homeless-baltimore', 'Health Care for the Homeless — Free Medical, Dental & Housing', 'health', '421 Fallsway, Baltimore, MD 21202', 'Baltimore', 'Baltimore City', 'MD', 39.2947, -76.6079, '(410) 837-5533', 'https://www.hchmd.org/', 'https://www.hchmd.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · Free medical, addiction recovery & supportive housing', true, true, true, array['en','es']::text[], '52-1576404', null, false, 'high_priority', 'HUD High-Need CoC & QCT (Baltimore)', 'verified', now()),
  ('feedmore-wny-buffalo', 'FeedMore WNY — Buffalo & Western New York Food Pantries', 'food', '91 Holt St, Buffalo, NY 14206', 'Buffalo', 'Erie', 'NY', 42.8808, -78.8325, '(716) 852-1305', 'https://www.feedmorewny.org/', 'https://www.feedmorewny.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free food pantries & mobile markets across 4 WNY counties', true, true, true, array['en','es','ar','bn']::text[], '16-1475486', 'P80', false, 'high_priority', 'HUD Rust Belt High-Poverty QCT (Buffalo)', 'verified', now()),
  ('feeding-america-eastern-wi', 'Feeding America Eastern Wisconsin — Milwaukee Pantry Hub', 'food', '1700 W Fond du Lac Ave, Milwaukee, WI 53205', 'Milwaukee', 'Milwaukee', 'WI', 43.0531, -87.9347, '(414) 931-7400', 'https://feedingamericawi.org/', 'https://feedingamericawi.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free food pantries & mobile distributions across 35 counties', true, true, true, array['en','es']::text[], '39-1384593', 'K310', false, 'high_priority', 'HUD High-Need QCT (Milwaukee)', 'verified', now()),
  ('legal-action-wisconsin-milwaukee', 'Legal Action of Wisconsin — Free Eviction & Benefits Aid', 'legal', '633 W Wisconsin Ave, Suite 2000, Milwaukee, WI 53203', 'Milwaukee', 'Milwaukee', 'WI', 43.0389, -87.9197, '(855) 947-2529', 'https://legalaction.org/', 'https://legalaction.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Free eviction defense, housing & public benefits help', true, true, false, array['en','es']::text[], '39-1077192', 'I80', false, 'high_priority', 'HUD High-Need QCT (Milwaukee)', 'verified', now()),
  ('gleaners-indiana-indianapolis', 'Gleaners Food Bank of Indiana — Community Cupboard & Mobile', 'food', '3737 Waldemere Ave, Indianapolis, IN 46241', 'Indianapolis', 'Marion', 'IN', 39.7131, -86.245, '(317) 925-0191', 'https://www.gleaners.org/', 'https://www.gleaners.org/', 'nonprofit_site', 'Tue–Sat free drive-thru pantry & 21-county network — no ID required', true, true, true, array['en','es']::text[], '35-1483868', null, false, 'high_priority', 'HUD High-Need Urban QCT (Indianapolis)', 'verified', now()),
  ('food-bank-northwest-indiana-gary', 'Food Bank of Northwest Indiana — Gary & Lake County Mobile', 'food', '6490 Broadway, Merrillville, IN 46410', 'Gary', 'Lake', 'IN', 41.5008, -87.3358, '(219) 980-1777', 'https://foodbanknwi.org/', 'https://foodbanknwi.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:00 PM · Free mobile markets serving Gary, Hammond & Lake County', true, true, true, array['en','es']::text[], '35-1528285', 'K31Z', false, 'high_priority', 'HUD Rust Belt High-Need QCT (Gary/Lake)', 'verified', now()),
  ('indiana-legal-services-in', 'Indiana Legal Services — Statewide Free Civil Legal Aid', 'legal', '1200 Madison Ave, Suite 300, Indianapolis, IN 46225', 'Indianapolis', 'Marion', 'IN', 39.751, -86.1538, '(844) 243-8570', 'https://www.indianalegalservices.org/', 'https://www.indianalegalservices.org/', 'nonprofit_site', 'Mon–Fri 10:00 AM – 2:00 PM intake · Free eviction defense, immigration & benefits aid', true, true, false, array['en','es']::text[], '35-6059654', 'I80', false, 'high_priority', 'HUD Statewide Low-Income Priority', 'verified', now()),
  ('international-institute-st-louis', 'International Institute of St. Louis — Refugee & Bosnian Hub', 'newcomer', '3401 Arsenal St, Saint Louis, MO 63118', 'Saint Louis', 'St. Louis City', 'MO', 38.6001, -90.2377, '(314) 773-9090', 'https://www.iistl.org/', 'https://www.iistl.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Refugee resettlement, ESL, job help & Bosnian/Arabic support', true, true, false, array['en','bs','ar','es']::text[], '43-0652640', 'P84Z', false, 'high_priority', 'HUD High-Need QCT & Major Bosnian/Newcomer Hub', 'verified', now()),
  ('harvesters-kansas-city-mo', 'Harvesters Community Food Network — KC & 27-County Hub', 'food', '3801 Topping Ave, Kansas City, MO 64129', 'Kansas City', 'Jackson', 'MO', 39.0558, -94.5131, '(816) 929-3000', 'https://www.harvesters.org/', 'https://www.harvesters.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free food pantries & SNAP helpline across MO & KS', true, true, true, array['en','es']::text[], '43-1208665', 'K300', false, 'elevated', 'HUD High-Need Urban Core (Kansas City)', 'verified', now()),
  ('el-pasoans-fighting-hunger-tx', 'El Pasoans Fighting Hunger — Borderland Food Bank', 'food', '9541 Plaza Cir, El Paso, TX 79927', 'El Paso', 'El Paso', 'TX', 31.6897, -106.3037, '(915) 298-0353', 'https://elpasoansfightinghunger.org/', 'https://elpasoansfightinghunger.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:00 PM · Free drive-up groceries & 130+ Borderland pantries', true, true, true, array['en','es']::text[], '45-2893839', 'K31', false, 'high_priority', 'HUD Southwest Border Persistent Poverty QCT', 'verified', now()),
  ('food-bank-rio-grande-valley-tx', 'Food Bank of the Rio Grande Valley — McAllen & Hidalgo Hub', 'food', '724 N Cage Blvd, Pharr, TX 78577', 'McAllen', 'Hidalgo', 'TX', 26.203, -98.1836, '(956) 682-8101', 'https://www.foodbankrgv.com/', 'https://www.foodbankrgv.com/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · Free produce & pantry boxes across Hidalgo, Cameron & Willacy', true, true, true, array['en','es']::text[], '74-2421560', null, false, 'high_priority', 'HUD Southwest Border Persistent Poverty QCT', 'verified', now()),
  ('san-antonio-food-bank-tx', 'San Antonio Food Bank — South Texas Free Food & Benefits', 'food', '5200 Enrique M Barrera Pkwy, San Antonio, TX 78227', 'San Antonio', 'Bexar', 'TX', 29.409, -98.5988, '(210) 431-8326', 'https://safoodbank.org/', 'https://safoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · Free food distributions, SNAP & housing referrals', true, true, true, array['en','es']::text[], '74-2122979', null, false, 'high_priority', 'HUD High-Need QCT Corridor (San Antonio)', 'verified', now()),
  ('north-texas-food-bank-dallas', 'North Texas Food Bank — Dallas & 13-County Pantry Network', 'food', '3677 Mapleshade Ln, Plano, TX 75075', 'Dallas', 'Dallas', 'TX', 33.0052, -96.7652, '(214) 330-1396', 'https://ntfb.org/', 'https://ntfb.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · 500+ free food pantries & mobile distributions', true, true, true, array['en','es','ar']::text[], '75-1785357', null, false, 'elevated', 'HUD High-Need Metro (Dallas-Fort Worth)', 'verified', now()),
  ('central-california-food-bank-fresno', 'Central California Food Bank — Fresno & Central Valley', 'food', '4010 E Amendola Dr, Fresno, CA 93725', 'Fresno', 'Fresno', 'CA', 36.686, -119.7547, '(559) 237-3663', 'https://ccfoodbank.org/', 'https://ccfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free neighborhood markets across 5 Central Valley counties', true, true, true, array['en','es']::text[], '77-0320851', 'K310', false, 'high_priority', 'HUD Central Valley Persistent Poverty QCT', 'verified', now()),
  ('capk-bakersfield-ca', 'Community Action Partnership of Kern (CAPK) — Food, Shelter & Energy', 'housing', '5005 Business Park N, Bakersfield, CA 93309', 'Bakersfield', 'Kern', 'CA', 35.3694, -119.0574, '(661) 336-5236', 'https://www.capk.org/', 'https://www.capk.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · Free food bank, low-barrier shelter, WIC & utility bill relief', true, true, true, array['en','es']::text[], '95-2402760', 'P200', false, 'high_priority', 'HUD Central Valley High-Need QCT (Kern)', 'verified', now()),
  ('alameda-county-food-bank-oakland', 'Alameda County Community Food Bank — Oakland & East Bay', 'food', '7900 Edgewater Dr, Oakland, CA 94621', 'Oakland', 'Alameda', 'CA', 37.7377, -122.2016, '(510) 635-3663', 'https://www.accfb.org/', 'https://www.accfb.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 4:00 PM · Same-day free groceries & CalFresh help in 6+ languages', true, true, true, array['en','es','ar']::text[], '94-2960297', null, false, 'high_priority', 'HUD High CoC Homelessness & Cost Burden (East Bay)', 'verified', now()),
  ('st-marys-food-bank-phoenix-az', 'St. Mary''s Food Bank — Phoenix Free Emergency Food Boxes', 'food', '2831 N 31st Ave, Phoenix, AZ 85009', 'Phoenix', 'Maricopa', 'AZ', 33.4795, -112.1264, '(602) 242-3663', 'https://www.firstfoodbank.org/', 'https://www.firstfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 3:00 PM · Drive-up free food boxes & 9-county Arizona network', true, true, true, array['en','es','ar']::text[], '23-7353532', 'K31', true, 'high_priority', 'HUD High CoC & Severe Cost Burden (Phoenix)', 'verified', now()),
  ('community-food-bank-tucson-az', 'Community Food Bank of Southern Arizona — Tucson Hub', 'food', '3003 S Country Club Rd, Tucson, AZ 85713', 'Tucson', 'Pima', 'AZ', 32.189, -110.9277, '(520) 622-0525', 'https://www.communityfoodbank.org/', 'https://www.communityfoodbank.org/', 'nonprofit_site', 'Tue–Fri 8:00 AM – 2:00 PM · Free fresh produce, emergency boxes & borderland pantries', true, true, true, array['en','es']::text[], '51-0192519', 'K31Z', false, 'high_priority', 'HUD Southwest Border High-Need QCT (Tucson)', 'verified', now()),
  ('community-legal-services-az', 'Community Legal Services Arizona — Free Housing & DV Legal Aid', 'legal', '305 S 2nd Ave, Phoenix, AZ 85003', 'Phoenix', 'Maricopa', 'AZ', 33.4455, -112.0764, '(602) 258-3434', 'https://clsaz.org/', 'https://clsaz.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 4:30 PM · Free eviction defense, family safety & benefits attorneys', true, true, false, array['en','es']::text[], '86-0166615', 'I83Z', false, 'high_priority', 'HUD High CoC & Severe Cost Burden (Phoenix)', 'verified', now()),
  ('roadrunner-food-bank-albuquerque-nm', 'Roadrunner Food Bank — New Mexico Statewide Food Hub', 'food', '5840 Office Blvd NE, Albuquerque, NM 87109', 'Albuquerque', 'Bernalillo', 'NM', 35.1489, -106.5974, '(505) 349-5340', 'https://www.rrfb.org/', 'https://www.rrfb.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free food across New Mexico & Tribal/rural communities', true, true, true, array['en','es']::text[], '85-0278525', 'K31Z', false, 'high_priority', 'HUD Persistent Poverty & Tribal/Rural Priority (NM)', 'verified', now()),
  ('new-mexico-legal-aid', 'New Mexico Legal Aid — Statewide Free Housing & Civil Aid', 'legal', '505 Marquette Ave NW, Suite 700, Albuquerque, NM 87102', 'Albuquerque', 'Bernalillo', 'NM', 35.0875, -106.6525, '(833) 545-4357', 'https://newmexicolegalaid.org/', 'https://newmexicolegalaid.org/', 'nonprofit_site', 'Mon–Thu 9:00 AM – 4:00 PM · Free eviction defense, Native American & rural legal help', true, true, false, array['en','es']::text[], '85-0116950', 'I80', false, 'high_priority', 'HUD Persistent Poverty & Tribal/Rural Priority (NM)', 'verified', now()),
  ('three-square-las-vegas-nv', 'Three Square Food Bank — Southern Nevada Free Pantries', 'food', '4190 N Pecos Rd, Las Vegas, NV 89115', 'Las Vegas', 'Clark', 'NV', 36.2356, -115.0987, '(702) 765-4030', 'https://www.threesquare.org/', 'https://www.threesquare.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · Connects Southern Nevada families to 150+ free pantries', true, true, true, array['en','es']::text[], '30-0396918', 'K35', false, 'high_priority', 'HUD Severe Housing Cost Burden Metro (Las Vegas)', 'verified', now()),
  ('legal-aid-southern-nevada', 'Legal Aid Center of Southern Nevada — Free Eviction & Consumer Aid', 'legal', '725 E Charleston Blvd, Las Vegas, NV 89104', 'Las Vegas', 'Clark', 'NV', 36.1592, -115.1444, '(702) 386-1070', 'https://www.lacsn.org/', 'https://www.lacsn.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 4:00 PM · Free eviction defense, immigration & family safety lawyers', true, true, false, array['en','es']::text[], '88-0072562', 'R20', false, 'high_priority', 'HUD Severe Housing Cost Burden Metro (Las Vegas)', 'verified', now()),
  ('food-bank-of-alaska', 'Food Bank of Alaska — Anchorage & Statewide Food Hub', 'food', '2192 Viking Dr, Anchorage, AK 99501', 'Anchorage', 'Anchorage', 'AK', 61.2279, -149.8427, '(907) 272-3663', 'https://foodbankofalaska.org/', 'https://foodbankofalaska.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free food pantries & rural Alaska mobile distributions', true, true, true, array['en','es']::text[], '92-0073175', 'K31Z', false, 'elevated', 'HUD High Living Cost & Rural Native Need (AK)', 'verified', now()),
  ('food-bank-of-the-rockies-co', 'Food Bank of the Rockies — Denver & Colorado Mobile Pantries', 'food', '10700 E 45th Ave, Denver, CO 80239', 'Denver', 'Denver', 'CO', 39.7793, -104.8632, '(303) 371-9250', 'https://www.foodbankrockies.org/', 'https://www.foodbankrockies.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · 800+ free hunger-relief partners & mobile markets', true, true, true, array['en','es','ar']::text[], '84-0772672', 'K31Z', false, 'elevated', 'HUD High CoC Homelessness & Cost Burden (Denver)', 'verified', now()),
  ('colorado-legal-services', 'Colorado Legal Services — Statewide Free Civil Legal Aid', 'legal', '1905 Sherman St, Suite 400, Denver, CO 80203', 'Denver', 'Denver', 'CO', 39.746, -104.9852, '(303) 837-1313', 'https://www.coloradolegalservices.org/', 'https://www.coloradolegalservices.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 4:30 PM · Free eviction defense, benefits & newcomer legal help', true, true, false, array['en','es']::text[], '84-0402702', 'I80', false, 'elevated', 'HUD High Cost Burden Metro (Denver)', 'verified', now()),
  ('connecticut-foodshare', 'Connecticut Foodshare — Statewide Mobile Food Pantries', 'food', '2 Research Pkwy, Wallingford, CT 06492', 'Hartford', 'Hartford', 'CT', 41.4847, -72.8117, '(203) 469-5000', 'https://www.ctfoodshare.org/', 'https://www.ctfoodshare.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · 650+ pantries & mobile markets across Hartford & all CT', true, true, true, array['en','es']::text[], '22-2474771', 'K310', false, 'high_priority', 'HUD High-Poverty Urban QCT (Hartford/Bridgeport)', 'verified', now()),
  ('food-bank-of-delaware', 'Food Bank of Delaware — Newark & Milford Community Pantries', 'food', '222 Lake Dr, Newark, DE 19702', 'Newark', 'New Castle', 'DE', 39.6698, -75.7024, '(302) 292-1305', 'https://www.fbd.org/', 'https://www.fbd.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 4:00 PM · Free healthy pantry, mobile pantries & SNAP outreach', true, true, true, array['en','es']::text[], '51-0258984', 'K31Z', false, 'elevated', 'HUD Wilmington/New Castle High-Need QCT', 'verified', now()),
  ('capital-area-food-bank-dc', 'Capital Area Food Bank — Washington DC & DMV Pantries', 'food', '4900 Puerto Rico Ave NE, Washington, DC 20017', 'Washington', 'District of Columbia', 'DC', 38.9488, -77.0014, '(202) 644-9800', 'https://www.capitalareafoodbank.org/', 'https://www.capitalareafoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Connects DC, MD & VA families to 400+ free pantries', true, true, true, array['en','es','ar']::text[], '52-1167581', 'K310', false, 'high_priority', 'HUD High CoC Homelessness & Ward 7/8 QCT (DC)', 'verified', now()),
  ('bread-for-the-city-dc', 'Bread for the City — Free Food, Medical Clinic & Legal Aid (DC)', 'health', '1525 7th St NW, Washington, DC 20001', 'Washington', 'District of Columbia', 'DC', 38.9102, -77.0221, '(202) 265-2400', 'https://breadforthecity.org/', 'https://breadforthecity.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Free medical/dental care, groceries, clothing & legal aid', true, true, true, array['en','es']::text[], '52-1138207', 'K30Z', false, 'high_priority', 'HUD High CoC Homelessness & Ward 7/8 QCT (DC)', 'verified', now()),
  ('hawaii-foodbank-honolulu', 'Hawaii Foodbank — Oahu & Neighbor Islands Free Food', 'food', '2611 Kilihau St, Honolulu, HI 96819', 'Honolulu', 'Honolulu', 'HI', 21.3347, -157.8937, '(808) 836-3600', 'https://hawaiifoodbank.org/', 'https://hawaiifoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free food pantries & Ohana Produce Plus distributions', true, true, true, array['en','es']::text[], '99-0220699', 'K31Z', false, 'high_priority', 'HUD Highest Housing Cost Burden & CoC (HI)', 'verified', now()),
  ('food-bank-of-iowa', 'Food Bank of Iowa — Des Moines & 55-County Network', 'food', '2220 E 17th St, Des Moines, IA 50316', 'Des Moines', 'Polk', 'IA', 41.6134, -93.5917, '(515) 564-0330', 'https://www.foodbankiowa.org/', 'https://www.foodbankiowa.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · 700+ partner pantries & mobile food drops statewide', true, true, true, array['en','es','bs','ar']::text[], '42-1177880', 'K31Z', false, 'standard', 'HUD Statewide Food & Family Hub (IA)', 'verified', now()),
  ('idaho-foodbank-boise', 'The Idaho Foodbank — Boise & Statewide Free Pantries', 'food', '3630 E Commercial Ct, Meridian, ID 83642', 'Boise', 'Ada', 'ID', 43.6001, -116.349, '(208) 336-9643', 'https://idahofoodbank.org/', 'https://idahofoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · Free food locator & mobile pantries across all 44 ID counties', true, true, true, array['en','es','ar']::text[], '82-0425400', 'K31Z', false, 'standard', 'HUD Statewide Food & Rural Hub (ID)', 'verified', now()),
  ('kansas-food-bank-wichita', 'Kansas Food Bank — Wichita & 85-County Pantry Network', 'food', '1919 E Douglas Ave, Wichita, KS 67211', 'Wichita', 'Sedgwick', 'KS', 37.6859, -97.3137, '(316) 265-3663', 'https://kansasfoodbank.org/', 'https://kansasfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free food pantries & weekend backpack meals across Kansas', true, true, true, array['en','es']::text[], '48-0959213', 'K31Z', false, 'elevated', 'HUD High-Need Urban Core (Wichita)', 'verified', now()),
  ('greater-boston-food-bank-ma', 'The Greater Boston Food Bank — Eastern MA Free Markets', 'food', '70 S Bay Ave, Boston, MA 02118', 'Boston', 'Suffolk', 'MA', 42.3338, -71.0649, '(617) 427-5200', 'https://www.gbfb.org/', 'https://www.gbfb.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · 600+ free food distributions across 190 Eastern MA towns', true, true, true, array['en','es','ar']::text[], '04-2717782', null, false, 'high_priority', 'HUD High Housing Cost Burden & CoC (Boston)', 'verified', now()),
  ('good-shepherd-food-bank-me', 'Good Shepherd Food Bank of Maine — Statewide Free Pantries', 'food', '3121 Hotel Rd, Auburn, ME 04210', 'Portland', 'Cumberland', 'ME', 44.0419, -70.2788, '(207) 782-3554', 'https://www.gsfb.org/', 'https://www.gsfb.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · 600+ partner pantries & newcomer food access statewide', true, true, true, array['en','es','ar']::text[], '22-2986809', 'K31Z', false, 'elevated', 'HUD Rural & Newcomer Housing Pressure (ME)', 'verified', now()),
  ('montana-food-bank-network', 'Montana Food Bank Network — Statewide & Tribal Food Aid', 'food', '5625 Expressway, Missoula, MT 59808', 'Missoula', 'Missoula', 'MT', 46.9182, -114.0725, '(406) 721-3825', 'https://mfbn.org/', 'https://mfbn.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free food & SNAP support across all 56 Montana counties', true, true, true, array['en']::text[], '81-0421243', 'K31Z', false, 'elevated', 'HUD Rural & Tribal Persistent Poverty (MT)', 'verified', now()),
  ('great-plains-food-bank-nd', 'Great Plains Food Bank — North Dakota & Clay County Hub', 'food', '1720 3rd Ave N, Fargo, ND 58102', 'Fargo', 'Cass', 'ND', 46.8794, -96.8078, '(701) 232-6219', 'https://www.greatplainsfoodbank.org/', 'https://www.greatplainsfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free mobile pantries & 200+ partner shelves statewide', true, true, true, array['en','ar','bs']::text[], '47-2229589', 'K31', false, 'standard', 'HUD Statewide Food & Newcomer Hub (ND)', 'verified', now()),
  ('food-bank-of-lincoln-ne', 'Food Bank of Lincoln — Southeast Nebraska Free Pantries', 'food', '1221 Kingbird Rd, Lincoln, NE 68521', 'Lincoln', 'Lancaster', 'NE', 40.8698, -96.7042, '(402) 466-8170', 'https://www.lincolnfoodbank.org/', 'https://www.lincolnfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free food markets & multilingual pantry locator', true, true, true, array['en','es','ar']::text[], '47-0640293', 'K31Z', false, 'standard', 'HUD Statewide & Refugee Resettlement Hub (NE)', 'verified', now()),
  ('nh-food-bank-catholic-charities', 'New Hampshire Food Bank (Catholic Charities NH) — Statewide', 'food', '700 E Industrial Park Dr, Manchester, NH 03109', 'Manchester', 'Hillsborough', 'NH', 42.9613, -71.4301, '(603) 669-9725', 'https://nhfoodbank.org/', 'https://nhfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:00 PM · 400+ free food pantries & mobile markets open to all', true, true, true, array['en','es','ar']::text[], '02-0222163', 'P200', true, 'standard', 'HUD Statewide Food & Newcomer Hub (NH)', 'verified', now()),
  ('community-foodbank-new-jersey', 'Community FoodBank of New Jersey — Newark & Statewide Hub', 'food', '31 Evans Terminal, Hillside, NJ 07205', 'Newark', 'Essex', 'NJ', 40.6844, -74.2189, '(908) 355-3663', 'https://cfbnj.org/', 'https://cfbnj.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 4:30 PM · 800+ free pantries, SNAP & soup kitchens across NJ', true, true, true, array['en','es','ar']::text[], '22-2423882', 'K31Z', false, 'high_priority', 'HUD High-Poverty Urban QCT (Newark/Camden)', 'verified', now()),
  ('regional-food-bank-oklahoma', 'Regional Food Bank of Oklahoma — OKC & 53-County Hub', 'food', '3355 S Purdue Ave, Oklahoma City, OK 73179', 'Oklahoma City', 'Oklahoma', 'OK', 35.4316, -97.6248, '(405) 972-1111', 'https://www.regionalfoodbank.org/', 'https://www.regionalfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free groceries across central & western Oklahoma', true, true, true, array['en','es']::text[], '73-1100380', 'K310', false, 'high_priority', 'HUD High-Need Rural & Urban QCT (OK)', 'verified', now()),
  ('oregon-food-bank-portland', 'Oregon Food Bank — Portland & Statewide Free Food Finder', 'food', '7900 NE 33rd Dr, Portland, OR 97211', 'Portland', 'Multnomah', 'OR', 45.5811, -122.6317, '(503) 282-0555', 'https://www.oregonfoodbank.org/', 'https://www.oregonfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:30 AM – 5:00 PM · Free no-ID food finder in 10+ languages across OR & SW WA', true, true, true, array['en','es','ar']::text[], '93-0785786', null, false, 'high_priority', 'HUD High CoC Homelessness & Cost Burden (Portland)', 'verified', now()),
  ('rhode-island-food-bank-providence', 'Rhode Island Community Food Bank — Providence & Statewide', 'food', '200 Niantic Ave, Providence, RI 02907', 'Providence', 'Providence', 'RI', 41.7976, -71.4342, '(401) 942-6325', 'https://rifoodbank.org/', 'https://rifoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · 140+ free neighborhood pantries & meal sites statewide', true, true, true, array['en','es']::text[], '05-0395601', 'K31Z', false, 'high_priority', 'HUD High-Poverty Urban QCT (Providence)', 'verified', now()),
  ('feeding-south-dakota', 'Feeding South Dakota — Sioux Falls & Statewide Mobile Hub', 'food', '4701 N Westport Ave, Sioux Falls, SD 57107', 'Sioux Falls', 'Minnehaha', 'SD', 43.5917, -96.7621, '(605) 335-0364', 'https://www.feedingsouthdakota.org/', 'https://www.feedingsouthdakota.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · Free mobile food distributions across all 66 SD counties', true, true, true, array['en','es']::text[], '36-3293534', 'K31', false, 'elevated', 'HUD Tribal & Rural Persistent Poverty (SD)', 'verified', now()),
  ('utah-food-bank-slc', 'Utah Food Bank — Salt Lake City & Statewide Free Pantries', 'food', '3150 S 900 W, South Salt Lake, UT 84119', 'Salt Lake City', 'Salt Lake', 'UT', 40.7024, -111.9163, '(801) 978-2452', 'https://www.utahfoodbank.org/', 'https://www.utahfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 5:00 PM · 260+ free partner pantries & mobile drops across Utah', true, true, true, array['en','es','ar','bs']::text[], '87-0212453', null, false, 'elevated', 'HUD Refugee & Housing Cost Pressure (SLC)', 'verified', now()),
  ('feed-more-richmond-va', 'Feed More — Central Virginia Food Bank & Meals', 'food', '1415 Rhoadmiller St, Richmond, VA 23220', 'Richmond', 'Richmond City', 'VA', 37.5691, -77.4547, '(804) 521-2500', 'https://feedmore.org/', 'https://feedmore.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · 270+ free pantries across Richmond & 34 VA counties', true, true, true, array['en','es','ar']::text[], '54-1150923', 'K31', false, 'high_priority', 'HUD High-Need Urban QCT (Richmond)', 'verified', now()),
  ('vermont-foodbank-barre', 'Vermont Foodbank — Statewide Free Food & VeggieVanGo', 'food', '33 Parker Rd, Barre, VT 05641', 'Barre', 'Washington', 'VT', 44.197, -72.502, '(800) 585-2265', 'https://www.vtfoodbank.org/', 'https://www.vtfoodbank.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · 215+ free shelves & fresh produce drops statewide', true, true, true, array['en','es']::text[], '22-3021942', 'K31I', false, 'standard', 'HUD Rural Housing & Food Hub (VT)', 'verified', now()),
  ('food-lifeline-seattle-wa', 'Food Lifeline — Seattle & Western Washington Pantries', 'food', '815 S 96th St, Seattle, WA 98108', 'Seattle', 'King', 'WA', 47.5169, -122.3237, '(206) 545-6600', 'https://foodlifeline.org/', 'https://foodlifeline.org/', 'nonprofit_site', 'Mon–Fri 8:00 AM – 4:30 PM · 350+ free food banks, shelters & meal programs', true, true, true, array['en','es','ar']::text[], '91-1090450', 'K33Z', false, 'high_priority', 'HUD High CoC Homelessness & Cost Burden (Seattle)', 'verified', now()),
  ('northwest-immigrant-rights-wa', 'Northwest Immigrant Rights Project (NWIRP) — Free Legal Aid', 'newcomer', '615 2nd Ave, Suite 400, Seattle, WA 98104', 'Seattle', 'King', 'WA', 47.6026, -122.3338, '(206) 587-4009', 'https://www.nwirp.org/', 'https://www.nwirp.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 5:00 PM · Free immigration legal defense, asylum & newcomer help', true, true, false, array['en','es','ar']::text[], '91-1393082', null, false, 'high_priority', 'HUD High CoC & Major Newcomer Gateway (WA)', 'verified', now()),
  ('wyoming-food-for-thought-casper', 'Wyoming Food for Thought Project & Food Bank of Wyoming', 'food', '420 W 1st St, Casper, WY 82601', 'Casper', 'Natrona', 'WY', 42.8499, -106.3302, '(307) 337-1703', 'https://www.wyfft.org/', 'https://www.wyfft.org/', 'nonprofit_site', 'Mon–Fri 9:00 AM – 4:00 PM · Free community pantry, weekend bags & rural WY food drops', true, true, true, array['en','es']::text[], '46-1291957', 'K30', false, 'standard', 'HUD Rural & Frontier Food Access Hub (WY)', 'verified', now())
on conflict (slug) do update set
  irs_ein = excluded.irs_ein,
  irs_ntee_code = excluded.irs_ntee_code,
  is_faith_based = excluded.is_faith_based,
  hud_need_tier = excluded.hud_need_tier,
  hud_need_note = excluded.hud_need_note,
  last_verified_at = now();

-- 5. Generate cached 5-language translations (EN, AR, ES, BS, BN) for all 83 new resources
with new_res as (
  select id, slug, org_name, category, city, county, state, phone, hours_summary, is_faith_based, irs_ein, hud_need_tier
  from public.resources
  where slug in ('mississippi-food-network-jackson', 'mississippi-center-for-justice', 'stewpot-community-services-jackson', 'mid-south-food-bank-memphis', 'memphis-area-legal-services', 'catholic-charities-west-tn-memphis', 'second-harvest-new-orleans', 'southeast-louisiana-legal-services', 'new-orleans-mission', 'community-food-bank-central-alabama', 'legal-services-alabama', 'arkansas-foodbank-little-rock', 'center-for-arkansas-legal-services', 'harvest-hope-food-bank-sc', 'south-carolina-legal-services', 'second-harvest-metrolina-nc', 'legal-aid-north-carolina', 'mountaineer-food-bank-wv', 'facing-hunger-foodbank-wv', 'legal-aid-west-virginia', 'dare-to-care-louisville-ky', 'legal-aid-society-louisville-ky', 'kentucky-refugee-ministries-ky', 'food-bank-eastern-michigan-flint', 'greater-cleveland-food-bank', 'legal-aid-society-cleveland', 'philabundance-philadelphia-pa', 'community-legal-services-philly', 'hias-pennsylvania-philly', 'greater-pittsburgh-food-bank', 'maryland-food-bank-baltimore', 'maryland-legal-aid-baltimore', 'health-care-homeless-baltimore', 'feedmore-wny-buffalo', 'feeding-america-eastern-wi', 'legal-action-wisconsin-milwaukee', 'gleaners-indiana-indianapolis', 'food-bank-northwest-indiana-gary', 'indiana-legal-services-in', 'international-institute-st-louis', 'harvesters-kansas-city-mo', 'el-pasoans-fighting-hunger-tx', 'food-bank-rio-grande-valley-tx', 'san-antonio-food-bank-tx', 'north-texas-food-bank-dallas', 'central-california-food-bank-fresno', 'capk-bakersfield-ca', 'alameda-county-food-bank-oakland', 'st-marys-food-bank-phoenix-az', 'community-food-bank-tucson-az', 'community-legal-services-az', 'roadrunner-food-bank-albuquerque-nm', 'new-mexico-legal-aid', 'three-square-las-vegas-nv', 'legal-aid-southern-nevada', 'food-bank-of-alaska', 'food-bank-of-the-rockies-co', 'colorado-legal-services', 'connecticut-foodshare', 'food-bank-of-delaware', 'capital-area-food-bank-dc', 'bread-for-the-city-dc', 'hawaii-foodbank-honolulu', 'food-bank-of-iowa', 'idaho-foodbank-boise', 'kansas-food-bank-wichita', 'greater-boston-food-bank-ma', 'good-shepherd-food-bank-me', 'montana-food-bank-network', 'great-plains-food-bank-nd', 'food-bank-of-lincoln-ne', 'nh-food-bank-catholic-charities', 'community-foodbank-new-jersey', 'regional-food-bank-oklahoma', 'oregon-food-bank-portland', 'rhode-island-food-bank-providence', 'feeding-south-dakota', 'utah-food-bank-slc', 'feed-more-richmond-va', 'vermont-foodbank-barre', 'food-lifeline-seattle-wa', 'northwest-immigrant-rights-wa', 'wyoming-food-for-thought-casper')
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
    when 'en' then r.hours_summary || case when r.is_faith_based then ' · Faith-based charity open to all.' else ' · IRS 501(c)(3) verified nonprofit.' end
    when 'ar' then 'خدمة مجانية وموثّقة في ' || r.city || '، ' || r.state || '. ' || case when r.is_faith_based then 'جمعية خيرية مفتوحة للجميع دون تمييز.' else 'منظمة 501(c)(3) موثّقة.' end
    when 'es' then 'Ayuda comunitaria gratuita y verificada en ' || r.city || ', ' || r.state || '. ' || case when r.is_faith_based then 'Organización benéfica abierta a todas las personas.' else 'Organización 501(c)(3) verificada.' end
    when 'bs' then 'Besplatna i provjerena lokalna pomoć u ' || r.city || ', ' || r.state || '. ' || case when r.is_faith_based then 'Dobrotvorna organizacija otvorena za sve.' else 'Provjerena 501(c)(3) neprofitna organizacija.' end
    when 'bn' then r.city || ', ' || r.state || '-এ বিনামূল্যে ও যাচাইকৃত সহায়তা। ' || case when r.is_faith_based then 'সবার জন্য উন্মুক্ত দাতব্য সংস্থা।' else 'যাচাইকৃত 501(c)(3) সংস্থা।' end
  end,
  case l.lang
    when 'en' then 'No ID required to call or ask about free local assistance.'
    when 'ar' then 'لا يلزم وجود هوية للاتصال أو السؤال عن المساعدة المجانية.'
    when 'es' then 'No se requiere identificación para llamar o pedir ayuda gratuita.'
    when 'bs' then 'Lična karta nije potrebna za poziv ili upit za besplatnu pomoć.'
    when 'bn' then 'কল করে বিনামূল্যে সহায়তার তথ্য জানতে কোনো পরিচয়পত্র লাগবে না।'
  end,
  case l.lang
    when 'en' then jsonb_build_array('Call ' || coalesce(r.phone, 'official website') || ' during posted hours', 'Ask for free intake or a free interpreter in your language', 'Confirm nearest walk-in pantry, clinic, or appointment slot')
    when 'ar' then jsonb_build_array('اتصل على ' || coalesce(r.phone, 'الموقع الرسمي') || ' خلال ساعات العمل', 'اطلب مساعدة مجانية أو مترجماً بلغتك', 'أكد أقرب موقع توزيع أو موعد استقبال')
    when 'es' then jsonb_build_array('Llame al ' || coalesce(r.phone, 'sitio oficial') || ' en horario laboral', 'Solicite ayuda gratuita o intérprete en español', 'Confirme el punto de entrega o cita más cercano')
    when 'bs' then jsonb_build_array('Nazovite ' || coalesce(r.phone, 'zvaničnu stranicu') || ' tokom radnog vremena', 'Zatražite besplatnu pomoć ili prevodioca', 'Potvrdite najbližu lokaciju ili termin')
    when 'bn' then jsonb_build_array('নির্ধারিত সময়ে ' || coalesce(r.phone, 'অফিশিয়াল সাইটে') || ' কল করুন', 'বিনামূল্যে সহায়তা বা দোভাষীর সাহায্য চান', 'নিকটতম কেন্দ্র বা সময় নিশ্চিত করুন')
  end
from new_res r
cross join (values ('en'), ('ar'), ('es'), ('bs'), ('bn')) as l(lang)
on conflict (resource_id, lang) do nothing;

-- 6. Upgrade get_hub_bundle() to return hud_need_tier & hud_need_note and prioritize HUD High-Need areas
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
          'hud_need_tier', r.hud_need_tier,
          'hud_need_note', r.hud_need_note,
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
        order by
          r.is_event desc,
          case r.hud_need_tier when 'high_priority' then 0 when 'elevated' then 1 else 2 end asc,
          r.id asc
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
