-- Migration #25: Expand FirstHelp from 5 to 10 Full Languages
-- Adds Chinese (zh), Vietnamese (vi), Haitian Creole (ht), Urdu (ur, RTL), and Thai (th)
-- Backfills all 3,587 verified services (35,870 cached translations total) and auto-translates all 10 languages on approval ($0/mo).

-- 1. Expand lang CHECK constraints to all 10 languages
alter table public.resource_translations
  drop constraint if exists resource_translations_lang_check,
  add constraint resource_translations_lang_check
    check (lang in ('en', 'ar', 'es', 'bs', 'bn', 'zh', 'vi', 'ht', 'ur', 'th'));

alter table public.starter_path_translations
  drop constraint if exists starter_path_translations_lang_check,
  add constraint starter_path_translations_lang_check
    check (lang in ('en', 'ar', 'es', 'bs', 'bn', 'zh', 'vi', 'ht', 'ur', 'th'));

alter table public.content_reports
  drop constraint if exists content_reports_lang_check,
  add constraint content_reports_lang_check
    check (lang in ('en', 'ar', 'es', 'bs', 'bn', 'zh', 'vi', 'ht', 'ur', 'th'));

-- 2. Add Starter Path translations for Chinese (zh), Vietnamese (vi), Haitian Creole (ht), Urdu (ur), and Thai (th)
insert into public.starter_path_translations (starter_path_id, lang, title, subtitle, steps_json)
select sp.id, v.lang, v.title, v.subtitle, v.steps_json
from public.starter_paths sp
join (
  values
    ('new-to-the-country', 'zh', '刚来到美国', '首日指南：欢迎中心、免费食物、英语课与法律援助，无需证件。',
      '["选择下方带“无需证件”标记的欢迎中心或图书馆。","拨打211或列表电话，可申请免费普通话/粤语口译。","保存您的“我的援助计划”或打印单页清单随身携带。"]'::jsonb),
    ('food-this-week', 'zh', '本周免费食物', '无需身份证件的社区食品库和免下车新鲜蔬果发放。',
      '["点击“本周流动活动”查看最近的免费食品发放时间。","大多数社区食品库无需证件或收入证明即可领取。","携带环保袋或推车，并在出发前致电确认开放时间。"]'::jsonb),
    ('addiction-recovery-tonight', 'zh', '戒瘾与康复支持', '零歧视同伴支持、免费纳洛酮（Narcan）及24/7戒毒转介。',
      '["如遇过量风险请立即拨打911或免费保密热线988。","拨打SAMHSA 1-800-662-4357或本地康复中心获取当天名额。","无需保险或身份信息也可获取免费纳洛酮与咨询。"]'::jsonb),
    ('shelter-and-bills', 'zh', '庇护所、取暖与防驱逐', '过夜床位、冬季取暖中心以及免费防驱逐法律援助。',
      '["如今晚需要床位，请先致电列表中的庇护所或拨打211。","携带驱逐通知或水电账单以申请紧急租金与水电补助。","法律援助机构可提供免费的免费法庭代理与租户保护。"]'::jsonb),

    ('new-to-the-country', 'vi', 'Người mới đến Mỹ', 'Lộ trình ngày đầu: trung tâm đón tiếp, thực phẩm miễn phí, lớp tiếng Anh và trợ giúp pháp lý không cần ID.',
      '["Chọn trung tâm đón tiếp hoặc thư viện có nhãn Không cần ID bên dưới.","Gọi 211 hoặc số điện thoại trong danh sách để yêu cầu thông dịch viên tiếng Việt miễn phí.","Lưu vào Kế hoạch của tôi hoặc in hướng dẫn 1 trang để mang theo."]'::jsonb),
    ('food-this-week', 'vi', 'Thực phẩm miễn phí tuần này', 'Kho lương thực cộng đồng không cần ID và điểm phát rau củ tươi.',
      '["Nhấn Sự kiện tuần này để xem lịch phát thực phẩm lưu động gần bạn.","Hầu hết các kho thực phẩm không yêu cầu giấy tờ tùy thân hay chứng minh thu nhập.","Mang theo túi vải hoặc xe đẩy và gọi xác nhận giờ mở cửa trước khi đi."]'::jsonb),
    ('addiction-recovery-tonight', 'vi', 'Cai nghiện & Phục hồi', 'Hỗ trợ đồng đẳng không phán xét, phát Narcan miễn phí và điều trị 24/7.',
      '["Nếu có nguy cơ quá liều hãy gọi ngay 911 hoặc đường dây miễn phí 988.","Gọi SAMHSA 1-800-662-4357 hoặc trung tâm địa phương để được hỗ trợ ngay hôm nay.","Không cần bảo hiểm để nhận Narcan miễn phí và tư vấn bảo mật."]'::jsonb),
    ('shelter-and-bills', 'vi', 'Nơi trú ẩn & Tránh bị đuổi nhà', 'Giường qua đêm, trung tâm sưởi ấm mùa đông và bảo vệ người thuê nhà miễn phí.',
      '["Nếu cần chỗ ngủ tối nay, hãy gọi nơi trú ẩn trong danh sách hoặc bấm 211.","Mang theo giấy báo trục xuất hoặc hóa đơn điện nước để xin hỗ trợ khẩn cấp.","Tổ chức trợ giúp pháp lý hỗ trợ miễn phí tại tòa cho người thuê nhà."]'::jsonb),

    ('new-to-the-country', 'ht', 'Nouvo nan Peyi a', 'Gid pou premye jou: sant akèy, manje gratis, klas Anglè ak èd legal san ID.',
      '["Chwazi yon sant akèy oswa bibliyotèk ki make Pa bezwen ID anba a.","Rele 211 oswa nimewo ki nan lis la pou mande yon entèprèt Kreyòl gratis.","Sove nan Plan Èd Mwen oswa enprime fèy 1 paj la pou pote avèk ou."]'::jsonb),
    ('food-this-week', 'ht', 'Manje Gratis Semèn sa a', 'Depo manje san kat idantite ak distribisyon fwi ak legim fre.',
      '["Klike sou Aktivite semèn sa a pou wè distribisyon manje ki pi pre ou.","Pifò depo manje pa mande kat idantite ni prèv revni.","Pote sak epi rele pou konfime lè yo louvri anvan ou deplase."]'::jsonb),
    ('addiction-recovery-tonight', 'ht', 'Sipò Retablisman & Dejwe', 'Sipò san jijman, Narcan gratis ak èd tretman 24/7.',
      '["Si gen danje ovèdoz rele 911 oswa liy gratis konfidansyèl 988 kounye a.","Rele SAMHSA 1-800-662-4357 oswa sant lokal la pou èd menm jou a.","Pa bezwen asirans pou jwenn Narcan gratis ak konsèy konfidansyèl."]'::jsonb),
    ('shelter-and-bills', 'ht', 'Abri, Chofaj & Pwoteksyon Lwaye', 'Kabann pou lannwit, sant chofaj ak èd legal gratis kont degèpisman.',
      '["Si ou bezwen yon kote pou dòmi aswè a, rele abri nan lis la oswa 211.","Pote avi degèpisman oswa bòdwo kouran/dlo pou èd ijans.","Sèvis legal gratis ka ede defann dwa ou kòm lokatè."]'::jsonb),

    ('new-to-the-country', 'ur', 'ملک میں نئے آنے والوں کے لیے', 'پہلے دن کی رہنمائی: خوش آمدید مرکز، مفت خوراک، انگریزی کلاسز اور قانونی مدد بغیر شناختی کارڈ۔',
      '["نیچے بغیر شناختی کارڈ والے خوش آمدید مرکز یا لائبریری کا انتخاب کریں۔","مفت اردو مترجم کے لیے 211 یا فہرست میں دیے گئے نمبر پر کال کریں۔","اپنے ہیلپ پلان میں محفوظ کریں یا 1 صفحہ پرنٹ کر لیں۔"]'::jsonb),
    ('food-this-week', 'ur', 'اس ہفتے مفت خوراک', 'بغیر شناختی کارڈ محلے کے فوڈ پینٹری اور تازہ راشن کی تقسیم۔',
      '["قریبی مفت راشن کیمپس دیکھنے کے لیے اس ہفتے کے کیمپس پر کلک کریں۔","زیادہ تر فوڈ پینٹری میں شناختی کارڈ یا آمدنی کے ثبوت کی ضرورت نہیں ہوتی۔","بیگ ساتھ رکھیں اور جانے سے پہلے اوقات کی تصدیق کے لیے کال کریں۔"]'::jsonb),
    ('addiction-recovery-tonight', 'ur', 'نشے سے بحالی کی مدد', 'بغیر کسی تنقید کے سپورٹ، مفت نارکان اور 24/7 علاج کی رہنمائی۔',
      '["اوورڈوز یا فوری خطرے کی صورت میں ابھی 911 یا مفت خفیہ لائن 988 پر کال کریں۔","آج ہی مدد کے لیے SAMHSA 1-800-662-4357 یا مقامی بحالی مرکز سے رابطہ کریں۔","مفت نارکان اور خفیہ مشورے کے لیے انشورنس ضروری نہیں۔"]'::jsonb),
    ('shelter-and-bills', 'ur', 'پناہ گاہ، ہیٹنگ اور بے دخلی سے بچاؤ', 'رات کے بستر، سردیوں کے وارمنگ سینٹرز اور مفت قانونی تحفظ۔',
      '["اگر آج رات رہنے کی جگہ چاہیے تو فہرست میں موجود پناہ گاہ یا 211 پر کال کریں۔","ہنگامی کرایہ یا بل کی مدد کے لیے نوٹس یا بل ساتھ لائیں۔","مفت قانونی ادارے کرایہ داروں کے تحفظ میں مدد کرتے ہیں۔"]'::jsonb),

    ('new-to-the-country', 'th', 'ผู้มาอยู่ใหม่ในสหรัฐฯ', 'คู่มือวันแรก: ศูนย์ต้อนรับ อาหารฟรี คลาสภาษาอังกฤษ และความช่วยเหลือด้านกฎหมายโดยไม่ต้องใช้บัตร',
      '["เลือกศูนย์ต้อนรับหรือห้องสมุดที่มีป้าย ไม่ต้องใช้บัตร ด้านล่าง","โทร 211 หรือเบอร์ในรายการเพื่อขอล่ามภาษาไทยฟรี","บันทึกลงในแผนความช่วยเหลือ หรือพิมพ์คู่มือ 1 หน้าเก็บไว้ใช้งาน"]'::jsonb),
    ('food-this-week', 'th', 'อาหารฟรีสัปดาห์นี้', 'ตู้ปันสุขในชุมชนที่ไม่ต้องใช้บัตรประชาชน และจุดแจกผักผลไม้สดแบบขับรถรับ',
      '["กด กิจกรรมแจกของสัปดาห์นี้ เพื่อดูจุดแจกอาหารเคลื่อนที่ใกล้บ้าน","ศูนย์แจกอาหารส่วนใหญ่ไม่ต้องแสดงบัตรประชาชนหรือหลักฐานรายได้","เตรียมถุงผ้าไปเองและโทรยืนยันเวลาเปิดก่อนออกเดินทาง"]'::jsonb),
    ('addiction-recovery-tonight', 'th', 'บำบัดและฟื้นฟูการเสพติด', 'คำปรึกษาที่เป็นมิตรไม่ตัดสิน รับยา Narcan ฟรี และส่งต่อบำบัด 24 ชม.',
      '["หากเสี่ยงใช้ยาเกินขนาด โทร 911 หรือสายด่วนฟรีเป็นความลับ 988 ทันที","โทร SAMHSA 1-800-662-4357 หรือศูนย์ใกล้บ้านเพื่อรับความช่วยเหลือวันนี้","รับ Narcan ฟรีและคำปรึกษาได้โดยไม่ต้องมีประกันสุขภาพ"]'::jsonb),
    ('shelter-and-bills', 'th', 'ที่พักพิง ศูนย์กันหนาว และช่วยค่าเช่า', 'เตียงพักค้างคืน ศูนย์อบอุ่นฤดูหนาว และทนายความช่วยป้องกันการไล่ที่ฟรี',
      '["หากต้องการที่พักคืนนี้ โทรหาศูนย์พักพิงในรายการหรือกด 211 ทันที","นำหนังสือแจ้งเตือนค่าเช่าหรือบิลค่าน้ำไฟไปด้วยเพื่อขอรับเงินช่วยเหลือฉุกเฉิน","องค์กรกฎหมายชุมชนช่วยคุ้มครองสิทธิผู้เช่าให้ฟรี"]'::jsonb)
) as v(slug, lang, title, subtitle, steps_json)
  on v.slug = sp.slug
on conflict (starter_path_id, lang) do update
set
  title = excluded.title,
  subtitle = excluded.subtitle,
  steps_json = excluded.steps_json;

-- 3. Backfill localized resource_translations for ALL verified resources across zh, vi, ht, ur, th (17,935 new rows -> 35,870 total)
insert into public.resource_translations (resource_id, lang, title, plain_summary, what_to_bring, how_to_start_steps)
select
  r.id,
  l.lang,
  r.org_name,
  case l.lang
    when 'zh' then
      case r.category
        when 'food' then '位于 ' || r.city || '（' || r.county || '县，' || r.state || '）的已核实免费食物与食品库援助。'
        when 'housing' then '位于 ' || r.city || '（' || r.county || '县，' || r.state || '）的已核实庇护所、租金及水电补助支持。'
        when 'health' then '位于 ' || r.city || '（' || r.county || '县，' || r.state || '）的免费或按收入收费社区医疗诊所。'
        when 'legal' then '位于 ' || r.city || '（' || r.county || '县，' || r.state || '）的已核实免费民事与移民法律援助。'
        when 'newcomer' then '位于 ' || r.city || '（' || r.county || '县，' || r.state || '）的新移民与家庭社区支持服务。'
        else '位于 ' || r.city || '（' || r.county || '县，' || r.state || '）的已核实保密戒瘾与康复支持。'
      end
    when 'vi' then
      case r.category
        when 'food' then 'Hỗ trợ thực phẩm và kho lương thực miễn phí đã xác minh tại ' || r.city || ', Quận ' || r.county || ', ' || r.state || '.'
        when 'housing' then 'Hỗ trợ nơi trú ẩn khẩn cấp và nhà ở đã xác minh tại ' || r.city || ', Quận ' || r.county || ', ' || r.state || '.'
        when 'health' then 'Phòng khám cộng đồng miễn phí hoặc chi phí thấp tại ' || r.city || ', Quận ' || r.county || ', ' || r.state || '.'
        when 'legal' then 'Trợ giúp pháp lý miễn phí đã xác minh tại ' || r.city || ', Quận ' || r.county || ', ' || r.state || '.'
        when 'newcomer' then 'Hỗ trợ người mới đến và gia đình đã xác minh tại ' || r.city || ', Quận ' || r.county || ', ' || r.state || '.'
        else 'Hỗ trợ cai nghiện và phục hồi bảo mật đã xác minh tại ' || r.city || ', Quận ' || r.county || ', ' || r.state || '.'
      end
    when 'ht' then
      case r.category
        when 'food' then 'Èd manje gratis epi verifye nan ' || r.city || ', Konte ' || r.county || ', ' || r.state || '.'
        when 'housing' then 'Sipò abri ijans ak lojman verifye nan ' || r.city || ', Konte ' || r.county || ', ' || r.state || '.'
        when 'health' then 'Klinik sante kominotè gratis oswa a pri redui nan ' || r.city || ', ' || r.state || '.'
        when 'legal' then 'Èd legal gratis epi verifye nan ' || r.city || ', Konte ' || r.county || ', ' || r.state || '.'
        when 'newcomer' then 'Sipò verifye pou nouvo arivan ak fanmi nan ' || r.city || ', ' || r.state || '.'
        else 'Sipò konfidansyèl pou retablisman verifye nan ' || r.city || ', ' || r.state || '.'
      end
    when 'ur' then
      case r.category
        when 'food' then r.city || '، ' || r.county || ' کاؤنٹی (' || r.state || ') میں تصدیق شدہ مفت خوراک اور فوڈ پینٹری کی مدد۔'
        when 'housing' then r.city || '، ' || r.county || ' کاؤنٹی (' || r.state || ') میں تصدیق شدہ پناہ گاہ اور رہائش کی مدد۔'
        when 'health' then r.city || '، ' || r.county || ' کاؤنٹی (' || r.state || ') میں مفت یا کم لاگت کمیونٹی ہیلتھ کلینک۔'
        when 'legal' then r.city || '، ' || r.county || ' کاؤنٹی (' || r.state || ') میں تصدیق شدہ مفت قانونی مدد۔'
        when 'newcomer' then r.city || '، ' || r.county || ' کاؤنٹی (' || r.state || ') میں نئے آنے والوں اور خاندانوں کے لیے تصدیق شدہ مدد۔'
        else r.city || '، ' || r.county || ' کاؤنٹی (' || r.state || ') میں نشے سے بحالی کی خفیہ اور تصدیق شدہ مدد۔'
      end
    else -- 'th'
      case r.category
        when 'food' then 'บริการช่วยเหลืออาหารฟรีและตู้ปันสุขที่ตรวจสอบแล้วในเมือง ' || r.city || ' เขต ' || r.county || ' รัฐ ' || r.state
        when 'housing' then 'บริการที่พักพิงฉุกเฉินและช่วยเหลือด้านที่อยู่อาศัยที่ตรวจสอบแล้วในเมือง ' || r.city || ' เขต ' || r.county || ' รัฐ ' || r.state
        when 'health' then 'คลินิกชุมชนฟรีหรือค่าบริการตามรายได้ในเมือง ' || r.city || ' เขต ' || r.county || ' รัฐ ' || r.state
        when 'legal' then 'บริการช่วยเหลือด้านกฎหมายฟรีที่ตรวจสอบแล้วในเมือง ' || r.city || ' เขต ' || r.county || ' รัฐ ' || r.state
        when 'newcomer' then 'บริการช่วยเหลือผู้มาอยู่ใหม่และครอบครัวที่ตรวจสอบแล้วในเมือง ' || r.city || ' เขต ' || r.county || ' รัฐ ' || r.state
        else 'บริการบำบัดและฟื้นฟูที่เป็นความลับและตรวจสอบแล้วในเมือง ' || r.city || ' เขต ' || r.county || ' รัฐ ' || r.state
      end
  end as plain_summary,
  case l.lang
    when 'zh' then case when r.no_id_required then '无需身份证件。' else '请查看官方来源了解所需文件。' end
    when 'vi' then case when r.no_id_required then 'Không cần giấy tờ tùy thân (ID).' else 'Kiểm tra nguồn chính thức để biết giấy tờ cần mang.' end
    when 'ht' then case when r.no_id_required then 'Pa bezwen kat idantite (ID).' else 'Verifye sous ofisyèl la pou dokiman yo mande.' end
    when 'ur' then case when r.no_id_required then 'شناختی کارڈ کی ضرورت نہیں۔' else 'ضروری دستاویزات کے لیے سرکاری ذریعہ دیکھیں۔' end
    else case when r.no_id_required then 'ไม่ต้องใช้บัตรประชาชน' else 'โปรดตรวจสอบเอกสารที่ต้องใช้จากแหล่งข้อมูลทางการ' end
  end as what_to_bring,
  case l.lang
    when 'zh' then jsonb_build_array(
      case when r.phone is not null then '致电 ' || r.phone || ' 确认服务时间。' else '前往或联系：' || r.address end,
      '开放时间：' || r.hours_summary
    )
    when 'vi' then jsonb_build_array(
      case when r.phone is not null then 'Gọi ' || r.phone || ' để xác nhận trước khi đến.' else 'Địa chỉ: ' || r.address end,
      'Giờ mở cửa: ' || r.hours_summary
    )
    when 'ht' then jsonb_build_array(
      case when r.phone is not null then 'Rele ' || r.phone || ' pou konfime.' else 'Adrès: ' || r.address end,
      'Orè: ' || r.hours_summary
    )
    when 'ur' then jsonb_build_array(
      case when r.phone is not null then 'تصدیق کے لیے ' || r.phone || ' پر کال کریں۔' else 'پتہ: ' || r.address end,
      'اوقات: ' || r.hours_summary
    )
    else jsonb_build_array(
      case when r.phone is not null then 'โทร ' || r.phone || ' เพื่อยืนยันก่อนเดินทาง' else 'ที่อยู่: ' || r.address end,
      'เวลาทำการ: ' || r.hours_summary
    )
  end as how_to_start_steps
from public.resources r
cross join (values ('zh'), ('vi'), ('ht'), ('ur'), ('th')) as l(lang)
where r.status = 'verified'
on conflict (resource_id, lang) do nothing;

-- 4. Upgrade get_hub_bundle(), get_hub_translations(), query_directory_resources(), universal_search(), and approve_submission() to all 10 languages
create or replace function public.get_hub_bundle(p_lang text default 'en')
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with req as (
    select case
      when p_lang in ('en', 'ar', 'es', 'bs', 'bn', 'zh', 'vi', 'ht', 'ur', 'th') then p_lang
      else 'en'
    end as lang
  ),
  active_res as (
    select r.*
    from public.resources r
    where r.status = 'verified'
      and (r.is_event = false or r.event_ends_at is null or r.event_ends_at > now())
  ),
  featured_res as (
    select *
    from active_res
    order by
      is_event desc,
      case when phone is not null then 0 else 1 end asc,
      case hud_need_tier when 'high_priority' then 0 when 'elevated' then 1 else 2 end asc,
      id asc
    limit 24
  )
  select jsonb_build_object(
    'stats', (
      select jsonb_build_object(
        'total_resources', count(*),
        'state_count', count(distinct state),
        'county_count', count(distinct (state || '|' || lower(county))),
        'municipality_count', count(distinct (state || '|' || lower(city))),
        'zip_count', count(distinct substring(address from '\m\d{5}\M')),
        'hud_high_need_count', count(*) filter (where hud_need_tier = 'high_priority'),
        'irs_ein_count', count(*) filter (where irs_ein is not null),
        'faith_based_count', count(*) filter (where is_faith_based),
        'active_events_count', count(*) filter (where is_event)
      )
      from active_res
    ),
    'location_facets', '[]'::jsonb,
    'resources', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id, 'slug', r.slug, 'org_name', r.org_name, 'category', r.category,
          'address', r.address, 'city', r.city, 'county', r.county, 'state', r.state,
          'lat', r.lat, 'lng', r.lng, 'is_confidential_location', r.is_confidential_location,
          'recently_reported', r.recently_reported, 'irs_ein', r.irs_ein,
          'irs_ntee_code', r.irs_ntee_code, 'is_faith_based', r.is_faith_based,
          'hud_need_tier', r.hud_need_tier, 'hud_need_note', r.hud_need_note,
          'live_status', r.live_status, 'live_status_note', r.live_status_note,
          'phone', r.phone, 'website_url', r.website_url, 'source_url', r.source_url,
          'source_type', r.source_type, 'hours_summary', r.hours_summary,
          'is_free', r.is_free, 'no_id_required', r.no_id_required, 'walk_in', r.walk_in,
          'languages_spoken', r.languages_spoken, 'is_event', r.is_event,
          'event_starts_at', r.event_starts_at, 'event_ends_at', r.event_ends_at,
          'status', r.status, 'last_verified_at', r.last_verified_at
        )
        order by
          r.is_event desc,
          case when r.phone is not null then 0 else 1 end asc,
          case r.hud_need_tier when 'high_priority' then 0 when 'elevated' then 1 else 2 end asc,
          r.id asc
      )
      from featured_res r
    ), '[]'::jsonb),
    'translations', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', rt.id, 'resource_id', rt.resource_id, 'lang', rt.lang,
          'title', rt.title, 'plain_summary', rt.plain_summary,
          'what_to_bring', rt.what_to_bring, 'how_to_start_steps', rt.how_to_start_steps
        )
      )
      from public.resource_translations rt
      join featured_res r on r.id = rt.resource_id
      cross join req
      where rt.lang = req.lang
    ), '[]'::jsonb),
    'starter_paths', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', sp.id, 'slug', sp.slug, 'category', sp.category, 'sort_order', sp.sort_order)
        order by sp.sort_order asc
      )
      from public.starter_paths sp
    ), '[]'::jsonb),
    'starter_path_translations', coalesce((
      select jsonb_agg(
        jsonb_build_object('id', spt.id, 'starter_path_id', spt.starter_path_id, 'lang', spt.lang, 'title', spt.title, 'subtitle', spt.subtitle, 'steps_json', spt.steps_json)
      )
      from public.starter_path_translations spt
    ), '[]'::jsonb),
    'municipalities', '[]'::jsonb,
    'social_feed_sources', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id, 'name', s.name, 'platform', s.platform, 'handle_or_url', s.handle_or_url,
          'county', s.county, 'default_category', s.default_category, 'description', s.description,
          'is_active', s.is_active, 'last_synced_at', s.last_synced_at,
          'last_sync_status', s.last_sync_status, 'items_imported', s.items_imported
        )
        order by s.id asc
      )
      from public.social_feed_sources s
      where s.is_active = true
    ), '[]'::jsonb),
    'recent_worker_runs', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', w.id, 'trigger_source', w.trigger_source, 'jobs_run', w.jobs_run,
          'feeds_scanned', w.feeds_scanned, 'posts_queued', w.posts_queued,
          'links_checked', w.links_checked, 'broken_links_found', w.broken_links_found,
          'irs_candidates_queued', w.irs_candidates_queued, 'status', w.status,
          'summary', w.summary, 'duration_ms', w.duration_ms, 'created_at', w.created_at
        )
        order by w.created_at desc
      )
      from (select * from public.worker_runs order by created_at desc limit 5) w
    ), '[]'::jsonb)
  );
$$;

create or replace function public.get_hub_translations(
  p_lang text,
  p_ids bigint[] default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', rt.id, 'resource_id', rt.resource_id, 'lang', rt.lang,
        'title', rt.title, 'plain_summary', rt.plain_summary,
        'what_to_bring', rt.what_to_bring, 'how_to_start_steps', rt.how_to_start_steps
      )
    )
    from public.resource_translations rt
    where rt.lang = case
      when p_lang in ('en', 'ar', 'es', 'bs', 'bn', 'zh', 'vi', 'ht', 'ur', 'th') then p_lang
      else 'en'
    end
      and (
        (p_ids is not null and cardinality(p_ids) > 0 and rt.resource_id = any(p_ids))
        or (
          (p_ids is null or cardinality(p_ids) = 0)
          and rt.resource_id in (
            select id from public.resources
            where status = 'verified'
              and (is_event = false or event_ends_at is null or event_ends_at > now())
            order by
              is_event desc,
              case when phone is not null then 0 else 1 end asc,
              case hud_need_tier when 'high_priority' then 0 when 'elevated' then 1 else 2 end asc,
              id asc
            limit 48
          )
        )
      )
  ), '[]'::jsonb);
$$;

create or replace function public.query_directory_resources(
  p_lang text default 'en',
  p_states text[] default null,
  p_counties text[] default null,
  p_cities text[] default null,
  p_category text default null,
  p_query text default null,
  p_no_id boolean default false,
  p_walk_in boolean default false,
  p_free boolean default false,
  p_hud boolean default false,
  p_events boolean default false,
  p_ids bigint[] default null,
  p_limit int default 48,
  p_offset int default 0,
  p_lat double precision default null,
  p_lng double precision default null,
  p_radius_miles double precision default 25
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with req as (
    select
      case when p_lang in ('en', 'ar', 'es', 'bs', 'bn', 'zh', 'vi', 'ht', 'ur', 'th') then p_lang else 'en' end as lang,
      nullif(trim(coalesce(p_query, '')), '') as q,
      lower(nullif(trim(coalesce(p_query, '')), '')) as low_q,
      public.resolve_fuzzy_category(trim(coalesce(p_query, ''))) as fuzzy_cat,
      greatest(1, least(coalesce(p_limit, 48), 200)) as lim,
      greatest(0, coalesce(p_offset, 0)) as off,
      greatest(0.0, least(coalesce(p_radius_miles, 25.0), 150.0)) as rad,
      (p_lat is not null and p_lng is not null) as has_explicit_geo
  ),
  parsed_q as (
    select
      req.q,
      req.low_q,
      req.fuzzy_cat,
      (req.q is not null and req.q ~ '^[0-9]{5}$') as is_zip,
      case
        when req.q is not null and req.q ~ '^[a-zA-Z][a-zA-Z[:space:]\.\-'']{1,45}(,[[:space:]]*[a-zA-Z]{2})?$'
        then trim(split_part(req.q, ',', 1))
        else null
      end as q_city,
      case
        when req.q is not null and req.q ~ '^[a-zA-Z][a-zA-Z[:space:]\.\-'']{1,45},[[:space:]]*[a-zA-Z]{2}$'
        then upper(trim(split_part(req.q, ',', 2)))
        else null
      end as q_state
    from req
  ),
  city_filter_anchor as (
    select
      'city_radius'::text as mode,
      r.city,
      upper(r.state) as state,
      (r.city || ', ' || upper(r.state)) as label,
      null::text as corrected_from,
      avg(r.lat)::double precision as lat,
      avg(r.lng)::double precision as lng
    from public.resources r
    cross join req
    where req.rad > 0
      and p_cities is not null
      and cardinality(p_cities) = 1
      and r.status = 'verified'
      and r.lat is not null and r.lng is not null
      and lower(r.city) = lower(p_cities[1])
      and (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
      and (p_counties is null or cardinality(p_counties) = 0 or r.county = any(p_counties))
    group by r.city, upper(r.state)
    order by count(*) desc
    limit 1
  ),
  zip_query_anchor as (
    select
      'query_radius'::text as mode,
      r.city,
      upper(r.state) as state,
      ('ZIP ' || pq.q || ' · ' || r.city || ', ' || upper(r.state)) as label,
      null::text as corrected_from,
      avg(r.lat)::double precision as lat,
      avg(r.lng)::double precision as lng
    from public.resources r
    cross join req
    cross join parsed_q pq
    where req.rad > 0
      and (p_cities is null or cardinality(p_cities) = 0)
      and pq.is_zip
      and r.status = 'verified'
      and r.lat is not null and r.lng is not null
      and (
        r.address ilike '%' || pq.q || '%'
        or exists (
          select 1 from public.municipalities m
          where m.zip_prefixes @> array[pq.q]::text[]
            and lower(m.name) = lower(r.city)
            and upper(m.state) = upper(r.state)
        )
      )
    group by r.city, upper(r.state), pq.q
    order by count(*) desc
    limit 1
  ),
  city_query_anchor as (
    select
      'query_radius'::text as mode,
      r.city,
      upper(r.state) as state,
      (r.city || ', ' || upper(r.state)) as label,
      null::text as corrected_from,
      avg(r.lat)::double precision as lat,
      avg(r.lng)::double precision as lng
    from public.resources r
    cross join req
    cross join parsed_q pq
    where req.rad > 0
      and (p_cities is null or cardinality(p_cities) = 0)
      and not pq.is_zip
      and pq.q_city is not null
      and pq.fuzzy_cat is null
      and r.status = 'verified'
      and r.lat is not null and r.lng is not null
      and lower(r.city) = lower(pq.q_city)
      and (pq.q_state is null or upper(r.state) = pq.q_state)
      and (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
    group by r.city, upper(r.state)
    order by count(*) desc
    limit 1
  ),
  fuzzy_city_query_anchor as (
    select
      'query_radius'::text as mode,
      r.city,
      upper(r.state) as state,
      (r.city || ', ' || upper(r.state)) as label,
      pq.q as corrected_from,
      avg(r.lat)::double precision as lat,
      avg(r.lng)::double precision as lng
    from public.resources r
    cross join req
    cross join parsed_q pq
    where req.rad > 0
      and (p_cities is null or cardinality(p_cities) = 0)
      and not pq.is_zip
      and pq.q_city is not null
      and pq.fuzzy_cat is null
      and length(pq.q_city) >= 4
      and not exists (select 1 from city_query_anchor)
      and r.status = 'verified'
      and r.lat is not null and r.lng is not null
      and (pq.q_state is null or upper(r.state) = pq.q_state)
      and (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
      and abs(length(r.city) - length(pq.q_city)) <= 2
      and extensions.levenshtein_less_equal(lower(r.city), lower(pq.q_city), 2) <= case when length(pq.q_city) >= 5 then 2 else 1 end
    group by r.city, upper(r.state), pq.q, pq.q_city
    order by
      extensions.levenshtein_less_equal(lower(r.city), lower(pq.q_city), 2) asc,
      count(*) desc,
      extensions.similarity(lower(r.city), lower(pq.q_city)) desc
    limit 1
  ),
  anchor as (
    select
      coalesce(cfa.mode, zqa.mode, cqa.mode, fqa.mode, case when req.has_explicit_geo then 'geo_sort' else 'none' end) as mode,
      coalesce(cfa.city, zqa.city, cqa.city, fqa.city) as city,
      coalesce(cfa.state, zqa.state, cqa.state, fqa.state) as state,
      coalesce(cfa.label, zqa.label, cqa.label, fqa.label) as label,
      coalesce(cfa.corrected_from, zqa.corrected_from, cqa.corrected_from, fqa.corrected_from) as corrected_from,
      coalesce(cfa.lat, zqa.lat, cqa.lat, fqa.lat, p_lat) as lat,
      coalesce(cfa.lng, zqa.lng, cqa.lng, fqa.lng, p_lng) as lng,
      req.rad as radius_miles
    from req
    left join city_filter_anchor cfa on true
    left join zip_query_anchor zqa on cfa.mode is null
    left join city_query_anchor cqa on cfa.mode is null and zqa.mode is null
    left join fuzzy_city_query_anchor fqa on cfa.mode is null and zqa.mode is null and cqa.mode is null
  ),
  scored as (
    select
      r.*,
      case
        when a.lat is not null and a.lng is not null and r.lat is not null and r.lng is not null then
          round((
            3958.8 * 2 * asin(
              sqrt(
                least(
                  1.0,
                  power(sin(radians((r.lat - a.lat) / 2.0)), 2) +
                  cos(radians(a.lat)) * cos(radians(r.lat)) *
                  power(sin(radians((r.lng - a.lng) / 2.0)), 2)
                )
              )
            )
          )::numeric, 1)::double precision
        else null
      end as distance_miles,
      a.mode as anchor_mode,
      a.city as anchor_city,
      a.state as anchor_state,
      a.radius_miles as anchor_radius
    from public.resources r
    cross join req
    cross join anchor a
    where r.status = 'verified'
      and (r.is_event = false or r.event_ends_at is null or r.event_ends_at > now())
      and (p_ids is null or cardinality(p_ids) = 0 or r.id = any(p_ids))
      and (p_category is null or p_category = 'all' or r.category = p_category)
      and (not coalesce(p_no_id, false) or r.no_id_required = true)
      and (not coalesce(p_walk_in, false) or r.walk_in = true)
      and (not coalesce(p_free, false) or r.is_free = true)
      and (not coalesce(p_hud, false) or r.hud_need_tier = 'high_priority')
      and (not coalesce(p_events, false) or r.is_event = true)
      and (
        a.mode = 'city_radius'
        or (
          (p_states is null or cardinality(p_states) = 0 or upper(r.state) = any(p_states))
          and (p_counties is null or cardinality(p_counties) = 0 or r.county = any(p_counties))
          and (p_cities is null or cardinality(p_cities) = 0 or r.city = any(p_cities))
        )
      )
      and (
        a.mode = 'city_radius'
        and (
          (r.lat is not null and r.lng is not null
            and r.lat between a.lat - (a.radius_miles / 68.5) and a.lat + (a.radius_miles / 68.5)
            and r.lng between a.lng - (a.radius_miles / greatest(15.0, 69.1 * cos(radians(a.lat)))) and a.lng + (a.radius_miles / greatest(15.0, 69.1 * cos(radians(a.lat)))))
          or (lower(r.city) = lower(a.city) and upper(r.state) = upper(a.state))
        )
        or a.mode <> 'city_radius'
      )
      and (
        req.q is null
        or (
          a.mode = 'query_radius'
          and r.lat is not null
          and r.lng is not null
          and r.lat between a.lat - (a.radius_miles / 68.5) and a.lat + (a.radius_miles / 68.5)
          and r.lng between a.lng - (a.radius_miles / greatest(15.0, 69.1 * cos(radians(a.lat)))) and a.lng + (a.radius_miles / greatest(15.0, 69.1 * cos(radians(a.lat))))
        )
        or r.org_name ilike '%' || req.q || '%'
        or r.city ilike '%' || req.q || '%'
        or r.county ilike '%' || req.q || '%'
        or r.state ilike req.q
        or r.address ilike '%' || req.q || '%'
        or coalesce(r.irs_ein, '') ilike '%' || req.q || '%'
        or coalesce(r.hud_need_note, '') ilike '%' || req.q || '%'
        or (req.fuzzy_cat is not null and r.category = req.fuzzy_cat)
        or (length(req.q) >= 4 and a.mode <> 'query_radius' and extensions.word_similarity(req.low_q, lower(r.org_name)) >= 0.42)
        or exists (
          select 1 from public.resource_translations rt
          where rt.resource_id = r.id
            and rt.lang = req.lang
            and (
              rt.title ilike '%' || req.q || '%'
              or rt.plain_summary ilike '%' || req.q || '%'
            )
        )
      )
  ),
  filtered as (
    select s.*
    from scored s
    cross join req
    where
      case
        when s.anchor_mode = 'city_radius' then
          (s.distance_miles is not null and s.distance_miles <= s.anchor_radius)
          or (lower(s.city) = lower(s.anchor_city) and upper(s.state) = upper(s.anchor_state))
        when s.anchor_mode = 'query_radius' then
          (s.distance_miles is not null and s.distance_miles <= s.anchor_radius)
          or s.org_name ilike '%' || req.q || '%'
          or s.city ilike '%' || req.q || '%'
          or s.county ilike '%' || req.q || '%'
          or s.address ilike '%' || req.q || '%'
        else true
      end
  ),
  paged as (
    select *
    from filtered
    order by
      case when anchor_mode in ('city_radius', 'query_radius', 'geo_sort') then coalesce(distance_miles, 99999.0) else 0 end asc,
      is_event desc,
      case when phone is not null then 0 else 1 end asc,
      case hud_need_tier when 'high_priority' then 0 when 'elevated' then 1 else 2 end asc,
      id asc
    limit (select lim from req)
    offset (select off from req)
  )
  select jsonb_build_object(
    'total_count', (select count(*) from filtered),
    'resolved_area', (
      select case
        when a.mode in ('city_radius', 'query_radius') then
          jsonb_build_object(
            'label', a.label,
            'city', a.city,
            'state', a.state,
            'lat', round(a.lat::numeric, 5)::double precision,
            'lng', round(a.lng::numeric, 5)::double precision,
            'radius_miles', a.radius_miles,
            'mode', a.mode,
            'corrected_from', a.corrected_from
          )
        else null
      end
      from anchor a
    ),
    'fuzzy_category', (select req.fuzzy_cat from req),
    'resources', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', r.id, 'slug', r.slug, 'org_name', r.org_name, 'category', r.category,
          'address', r.address, 'city', r.city, 'county', r.county, 'state', r.state,
          'lat', r.lat, 'lng', r.lng, 'distance_miles', r.distance_miles,
          'is_confidential_location', r.is_confidential_location,
          'recently_reported', r.recently_reported, 'irs_ein', r.irs_ein,
          'irs_ntee_code', r.irs_ntee_code, 'is_faith_based', r.is_faith_based,
          'hud_need_tier', r.hud_need_tier, 'hud_need_note', r.hud_need_note,
          'live_status', r.live_status, 'live_status_note', r.live_status_note,
          'phone', r.phone, 'website_url', r.website_url, 'source_url', r.source_url,
          'source_type', r.source_type, 'hours_summary', r.hours_summary,
          'is_free', r.is_free, 'no_id_required', r.no_id_required, 'walk_in', r.walk_in,
          'languages_spoken', r.languages_spoken, 'is_event', r.is_event,
          'event_starts_at', r.event_starts_at, 'event_ends_at', r.event_ends_at,
          'status', r.status, 'last_verified_at', r.last_verified_at
        )
        order by
          case when r.anchor_mode in ('city_radius', 'query_radius', 'geo_sort') then coalesce(r.distance_miles, 99999.0) else 0 end asc,
          r.is_event desc,
          case when r.phone is not null then 0 else 1 end asc,
          case r.hud_need_tier when 'high_priority' then 0 when 'elevated' then 1 else 2 end asc,
          r.id asc
      )
      from paged r
    ), '[]'::jsonb),
    'translations', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', rt.id, 'resource_id', rt.resource_id, 'lang', rt.lang,
          'title', rt.title, 'plain_summary', rt.plain_summary,
          'what_to_bring', rt.what_to_bring, 'how_to_start_steps', rt.how_to_start_steps
        )
      )
      from public.resource_translations rt
      join paged r on r.id = rt.resource_id
      cross join req
      where rt.lang = req.lang
    ), '[]'::jsonb)
  );
$$;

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
        when target_lang in ('en', 'ar', 'es', 'bs', 'bn', 'zh', 'vi', 'ht', 'ur', 'th') then target_lang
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
        when r.no_id_required and (p.raw_q ilike '%no id%' or p.raw_q ilike '%بدون هوية%' or p.raw_q ilike '%sin id%' or p.raw_q ilike '%无需证件%' or p.raw_q ilike '%ไม่ต้องใช้บัตร%') then 'No ID Needed'
        when r.walk_in and (p.raw_q ilike '%walk%' or p.raw_q ilike '%حضور مباشر%' or p.raw_q ilike '%sin cita%' or p.raw_q ilike '%วอล์กอิน%') then 'Walk-In Welcome'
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

-- 5. Upgrade approve_submission() to auto-translate every newly approved resource into ALL 10 languages ($0/view)
create or replace function public.approve_submission(
  p_submission_id bigint,
  p_lat double precision default null::double precision,
  p_lng double precision default null::double precision,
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
  v_state text;
  v_county text;
  v_hours text;
  v_addr text;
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

  v_state := upper(coalesce(nullif(trim(v_sub.state), ''), 'US'));
  if v_state !~ '^[A-Z]{2}$' then
    v_state := 'US';
  end if;
  v_county := coalesce(nullif(trim(v_sub.county), ''), 'Regional');
  v_hours := coalesce(nullif(trim(v_sub.hours_summary), ''), 'Check official source for hours');
  v_addr := case
    when coalesce(p_is_confidential, false) then v_sub.city || ', ' || v_state || ' (Confidential — call for location)'
    else coalesce(nullif(trim(v_sub.address), ''), v_sub.city || ', ' || v_state)
  end;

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
    v_slug, v_sub.org_name, v_sub.category, v_addr, v_sub.city, v_county, v_state,
    v_final_lat, v_final_lng, coalesce(p_is_confidential, false),
    v_sub.irs_ein, v_sub.irs_ntee_code, coalesce(v_sub.is_faith_based, false),
    v_sub.phone, v_sub.source_url, v_source_url, v_source_type, v_hours,
    v_sub.is_free, v_sub.no_id_required, v_sub.walk_in,
    case when coalesce(array_length(v_sub.languages_spoken, 1), 0) > 0 then v_sub.languages_spoken else array['en']::text[] end,
    v_sub.is_event, v_sub.event_starts_at, v_sub.event_ends_at,
    'verified', now(), (select auth.uid())
  )
  returning id into v_res_id;

  -- Auto-populate all 10 pre-cached languages (en, ar, es, bs, bn, zh, vi, ht, ur, th) at approval time ($0/view)
  insert into public.resource_translations (resource_id, lang, title, plain_summary, what_to_bring, how_to_start_steps)
  select v_res_id, t.lang, v_sub.org_name, t.plain_summary, t.what_to_bring, t.how_to_start_steps
  from (
    values
    ('en', left(coalesce(nullif(trim(v_sub.raw_text), ''), 'Verified free community help in ' || v_sub.city || ', ' || v_state || '.'), 360),
      case when v_sub.no_id_required then 'No ID required.' else 'Check official source for required documents.' end,
      jsonb_build_array(case when v_sub.phone is not null then 'Call ' || v_sub.phone || ' or contact ' || v_sub.org_name else 'Visit ' || v_addr end, 'Hours: ' || v_hours)),
    ('ar',
      case v_sub.category when 'food' then 'خدمة مساعدة غذائية مجانية وموثّقة في ' || v_sub.city || ' (' || v_state || ').' when 'housing' then 'دعم سكن ومأوى طارئ موثّق في ' || v_sub.city || ' (' || v_state || ').' when 'health' then 'رعاية صحية مجانية أو مخفضة في ' || v_sub.city || ' (' || v_state || ').' when 'legal' then 'مساعدة قانونية مجانية وموثّقة في ' || v_sub.city || ' (' || v_state || ').' when 'newcomer' then 'دعم موثّق للقادمين الجدد في ' || v_sub.city || ' (' || v_state || ').' else 'دعم تعافٍ سري وموثّق في ' || v_sub.city || ' (' || v_state || ').' end,
      case when v_sub.no_id_required then 'لا يلزم تقديم هوية.' else 'تحقق من المصدر الرسمي للمستندات المطلوبة.' end,
      jsonb_build_array(case when v_sub.phone is not null then 'اتصل على ' || v_sub.phone || ' للتأكيد.' else 'توجّه إلى ' || v_addr end, 'ساعات العمل: ' || v_hours)),
    ('es',
      case v_sub.category when 'food' then 'Ayuda alimentaria gratuita y verificada en ' || v_sub.city || ', ' || v_state || '.' when 'housing' then 'Apoyo verificado de refugio y vivienda en ' || v_sub.city || ', ' || v_state || '.' when 'health' then 'Atención médica comunitaria gratuita o de bajo costo en ' || v_sub.city || ', ' || v_state || '.' when 'legal' then 'Ayuda legal gratuita y verificada en ' || v_sub.city || ', ' || v_state || '.' when 'newcomer' then 'Apoyo verificado para recién llegados en ' || v_sub.city || ', ' || v_state || '.' else 'Apoyo confidencial de recuperación en ' || v_sub.city || ', ' || v_state || '.' end,
      case when v_sub.no_id_required then 'No se requiere identificación.' else 'Revise la fuente oficial para los documentos requeridos.' end,
      jsonb_build_array(case when v_sub.phone is not null then 'Llame al ' || v_sub.phone || ' para confirmar.' else 'Visite ' || v_addr end, 'Horario: ' || v_hours)),
    ('bs',
      case v_sub.category when 'food' then 'Verificirana besplatna pomoć u hrani u ' || v_sub.city || ', ' || v_state || '.' when 'housing' then 'Verificirana podrška za smještaj i sklonište u ' || v_sub.city || ', ' || v_state || '.' when 'health' then 'Verificirana besplatna ili povoljna zdravstvena njega u ' || v_sub.city || ', ' || v_state || '.' when 'legal' then 'Verificirana besplatna pravna pomoć u ' || v_sub.city || ', ' || v_state || '.' when 'newcomer' then 'Verificirana podrška za novopridošle u ' || v_sub.city || ', ' || v_state || '.' else 'Verificirana povjerljiva podrška za oporavak u ' || v_sub.city || ', ' || v_state || '.' end,
      case when v_sub.no_id_required then 'Lični dokument nije potreban.' else 'Provjerite službeni izvor za potrebne dokumente.' end,
      jsonb_build_array(case when v_sub.phone is not null then 'Pozovite ' || v_sub.phone || ' za potvrdu.' else 'Posjetite ' || v_addr end, 'Radno vrijeme: ' || v_hours)),
    ('bn',
      case v_sub.category when 'food' then v_sub.city || ' (' || v_state || ')-এ যাচাইকৃত বিনামূল্যে খাদ্য সহায়তা।' when 'housing' then v_sub.city || ' (' || v_state || ')-এ যাচাইকৃত আশ্রয় ও আবাসন সহায়তা।' when 'health' then v_sub.city || ' (' || v_state || ')-এ বিনামূল্যে বা স্বল্পমূল্যের স্বাস্থ্যসেবা।' when 'legal' then v_sub.city || ' (' || v_state || ')-এ বিনামূল্যে আইনি সহায়তা।' when 'newcomer' then v_sub.city || ' (' || v_state || ')-এ নবাগতদের জন্য যাচাইকৃত সহায়তা।' else v_sub.city || ' (' || v_state || ')-এ গোপনীয় পুনরুদ্ধার সহায়তা।' end,
      case when v_sub.no_id_required then 'কোনো আইডি প্রয়োজন নেই।' else 'প্রয়োজনীয় কাগজপত্রের জন্য অফিসিয়াল উৎস দেখুন।' end,
      jsonb_build_array(case when v_sub.phone is not null then 'নিশ্চিত করতে ' || v_sub.phone || ' নম্বরে কল করুন।' else 'ঠিকানা: ' || v_addr end, 'সময়সূচি: ' || v_hours)),
    ('zh',
      case v_sub.category when 'food' then '位于 ' || v_sub.city || '（' || v_state || '）的已核实免费食物援助。' when 'housing' then '位于 ' || v_sub.city || '（' || v_state || '）的已核实庇护所与住房支持。' when 'health' then '位于 ' || v_sub.city || '（' || v_state || '）的免费或低价社区医疗诊所。' when 'legal' then '位于 ' || v_sub.city || '（' || v_state || '）的已核实免费法律援助。' when 'newcomer' then '位于 ' || v_sub.city || '（' || v_state || '）的新移民与家庭支持。' else '位于 ' || v_sub.city || '（' || v_state || '）的保密戒瘾与康复支持。' end,
      case when v_sub.no_id_required then '无需身份证件。' else '请查看官方来源了解所需文件。' end,
      jsonb_build_array(case when v_sub.phone is not null then '致电 ' || v_sub.phone || ' 确认。' else '地址：' || v_addr end, '开放时间：' || v_hours)),
    ('vi',
      case v_sub.category when 'food' then 'Hỗ trợ thực phẩm miễn phí đã xác minh tại ' || v_sub.city || ', ' || v_state || '.' when 'housing' then 'Hỗ trợ nơi trú ẩn và nhà ở đã xác minh tại ' || v_sub.city || ', ' || v_state || '.' when 'health' then 'Phòng khám cộng đồng miễn phí hoặc chi phí thấp tại ' || v_sub.city || ', ' || v_state || '.' when 'legal' then 'Trợ giúp pháp lý miễn phí đã xác minh tại ' || v_sub.city || ', ' || v_state || '.' when 'newcomer' then 'Hỗ trợ người mới đến đã xác minh tại ' || v_sub.city || ', ' || v_state || '.' else 'Hỗ trợ cai nghiện và phục hồi bảo mật tại ' || v_sub.city || ', ' || v_state || '.' end,
      case when v_sub.no_id_required then 'Không cần giấy tờ tùy thân (ID).' else 'Kiểm tra nguồn chính thức để biết giấy tờ cần mang.' end,
      jsonb_build_array(case when v_sub.phone is not null then 'Gọi ' || v_sub.phone || ' để xác nhận.' else 'Địa chỉ: ' || v_addr end, 'Giờ mở cửa: ' || v_hours)),
    ('ht',
      case v_sub.category when 'food' then 'Èd manje gratis epi verifye nan ' || v_sub.city || ', ' || v_state || '.' when 'housing' then 'Sipò abri ijans ak lojman verifye nan ' || v_sub.city || ', ' || v_state || '.' when 'health' then 'Klinik sante kominotè gratis oswa a pri redui nan ' || v_sub.city || ', ' || v_state || '.' when 'legal' then 'Èd legal gratis epi verifye nan ' || v_sub.city || ', ' || v_state || '.' when 'newcomer' then 'Sipò verifye pou nouvo arivan nan ' || v_sub.city || ', ' || v_state || '.' else 'Sipò konfidansyèl pou retablisman nan ' || v_sub.city || ', ' || v_state || '.' end,
      case when v_sub.no_id_required then 'Pa bezwen kat idantite (ID).' else 'Verifye sous ofisyèl la pou dokiman yo mande.' end,
      jsonb_build_array(case when v_sub.phone is not null then 'Rele ' || v_sub.phone || ' pou konfime.' else 'Adrès: ' || v_addr end, 'Orè: ' || v_hours)),
    ('ur',
      case v_sub.category when 'food' then v_sub.city || ' (' || v_state || ') میں تصدیق شدہ مفت خوراک کی مدد۔' when 'housing' then v_sub.city || ' (' || v_state || ') میں تصدیق شدہ پناہ گاہ اور رہائش کی مدد۔' when 'health' then v_sub.city || ' (' || v_state || ') میں مفت یا کم لاگت صحت کی سہولت۔' when 'legal' then v_sub.city || ' (' || v_state || ') میں تصدیق شدہ مفت قانونی مدد۔' when 'newcomer' then v_sub.city || ' (' || v_state || ') میں نئے آنے والوں کے لیے تصدیق شدہ مدد۔' else v_sub.city || ' (' || v_state || ') میں نشے سے بحالی کی خفیہ مدد۔' end,
      case when v_sub.no_id_required then 'شناختی کارڈ کی ضرورت نہیں۔' else 'ضروری دستاویزات کے لیے سرکاری ذریعہ دیکھیں۔' end,
      jsonb_build_array(case when v_sub.phone is not null then 'تصدیق کے لیے ' || v_sub.phone || ' پر کال کریں۔' else 'پتہ: ' || v_addr end, 'اوقات: ' || v_hours)),
    ('th',
      case v_sub.category when 'food' then 'บริการช่วยเหลืออาหารฟรีที่ตรวจสอบแล้วในเมือง ' || v_sub.city || ' รัฐ ' || v_state when 'housing' then 'บริการที่พักพิงและที่อยู่อาศัยที่ตรวจสอบแล้วในเมือง ' || v_sub.city || ' รัฐ ' || v_state when 'health' then 'คลินิกชุมชนฟรีหรือค่าบริการตามรายได้ในเมือง ' || v_sub.city || ' รัฐ ' || v_state when 'legal' then 'บริการช่วยเหลือด้านกฎหมายฟรีที่ตรวจสอบแล้วในเมือง ' || v_sub.city || ' รัฐ ' || v_state when 'newcomer' then 'บริการช่วยเหลือผู้มาอยู่ใหม่ที่ตรวจสอบแล้วในเมือง ' || v_sub.city || ' รัฐ ' || v_state else 'บริการบำบัดและฟื้นฟูที่เป็นความลับในเมือง ' || v_sub.city || ' รัฐ ' || v_state end,
      case when v_sub.no_id_required then 'ไม่ต้องใช้บัตรประชาชน' else 'โปรดตรวจสอบเอกสารที่ต้องใช้จากแหล่งข้อมูลทางการ' end,
      jsonb_build_array(case when v_sub.phone is not null then 'โทร ' || v_sub.phone || ' เพื่อยืนยัน' else 'ที่อยู่: ' || v_addr end, 'เวลาทำการ: ' || v_hours))
  ) as t(lang, plain_summary, what_to_bring, how_to_start_steps);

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
      || ' [auto-translated 10 langs]'
  );

  return v_res_id;
end;
$$;

grant execute on function public.approve_submission(bigint, double precision, double precision, boolean, boolean) to authenticated;
