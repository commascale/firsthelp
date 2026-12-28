-- Migration #20: Auto-populate all 5 pre-cached languages (en, ar, es, bs, bn) on every approved submission
-- Ensures newly approved community flyers and worker-discovered IRS 501(c)(3) nonprofits immediately
-- appear natively in English, Arabic (RTL), Spanish, Bosnian, and Bengali at $0/view.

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
    v_slug,
    v_sub.org_name,
    v_sub.category,
    v_addr,
    v_sub.city,
    v_county,
    v_state,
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
    v_hours,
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

  -- Auto-populate all 5 pre-cached languages (en, ar, es, bs, bn) at approval time ($0/view)
  insert into public.resource_translations (
    resource_id, lang, title, plain_summary, what_to_bring, how_to_start_steps
  ) values
  (
    v_res_id,
    'en',
    v_sub.org_name,
    left(coalesce(nullif(trim(v_sub.raw_text), ''), 'Verified free community help in ' || v_sub.city || ', ' || v_state || '.'), 360),
    case when v_sub.no_id_required then 'No ID required.' else 'Check official source for required documents.' end,
    jsonb_build_array(
      case when v_sub.phone is not null then 'Call ' || v_sub.phone || ' or contact ' || v_sub.org_name else 'Visit ' || v_addr end,
      'Hours: ' || v_hours
    )
  ),
  (
    v_res_id,
    'ar',
    v_sub.org_name,
    case v_sub.category
      when 'food' then 'خدمة مساعدة غذائية مجانية وموثّقة في ' || v_sub.city || '، مقاطعة ' || v_county || ' (' || v_state || ').'
      when 'housing' then 'دعم سكن ومأوى طارئ موثّق في ' || v_sub.city || '، مقاطعة ' || v_county || ' (' || v_state || ').'
      when 'health' then 'رعاية صحية مجانية أو مخفضة التكلفة موثّقة في ' || v_sub.city || '، مقاطعة ' || v_county || ' (' || v_state || ').'
      when 'legal' then 'مساعدة قانونية مجانية وموثّقة في ' || v_sub.city || '، مقاطعة ' || v_county || ' (' || v_state || ').'
      when 'newcomer' then 'دعم موثّق للقادمين الجدد والأسر في ' || v_sub.city || '، مقاطعة ' || v_county || ' (' || v_state || ').'
      else 'دعم تعافٍ سري وموثّق في ' || v_sub.city || '، مقاطعة ' || v_county || ' (' || v_state || ').'
    end,
    case when v_sub.no_id_required then 'لا يلزم تقديم هوية.' else 'تحقق من المصدر الرسمي للمستندات المطلوبة.' end,
    jsonb_build_array(
      case when v_sub.phone is not null then 'اتصل على ' || v_sub.phone || ' للتأكيد.' else 'توجّه إلى ' || v_addr end,
      'ساعات العمل: ' || v_hours
    )
  ),
  (
    v_res_id,
    'es',
    v_sub.org_name,
    case v_sub.category
      when 'food' then 'Ayuda alimentaria gratuita y verificada en ' || v_sub.city || ', condado de ' || v_county || ', ' || v_state || '.'
      when 'housing' then 'Apoyo verificado de refugio y vivienda en ' || v_sub.city || ', condado de ' || v_county || ', ' || v_state || '.'
      when 'health' then 'Atención médica comunitaria gratuita o de bajo costo en ' || v_sub.city || ', ' || v_state || '.'
      when 'legal' then 'Ayuda legal civil gratuita y verificada en ' || v_sub.city || ', condado de ' || v_county || ', ' || v_state || '.'
      when 'newcomer' then 'Apoyo verificado para recién llegados y familias en ' || v_sub.city || ', ' || v_state || '.'
      else 'Apoyo confidencial y verificado de recuperación en ' || v_sub.city || ', ' || v_state || '.'
    end,
    case when v_sub.no_id_required then 'No se requiere identificación.' else 'Revise la fuente oficial para los documentos requeridos.' end,
    jsonb_build_array(
      case when v_sub.phone is not null then 'Llame al ' || v_sub.phone || ' para confirmar.' else 'Visite ' || v_addr end,
      'Horario: ' || v_hours
    )
  ),
  (
    v_res_id,
    'bs',
    v_sub.org_name,
    case v_sub.category
      when 'food' then 'Verificirana besplatna pomoć u hrani u ' || v_sub.city || ', okrug ' || v_county || ', ' || v_state || '.'
      when 'housing' then 'Verificirana podrška za smještaj i sklonište u ' || v_sub.city || ', okrug ' || v_county || ', ' || v_state || '.'
      when 'health' then 'Verificirana besplatna ili povoljna zdravstvena njega u ' || v_sub.city || ', ' || v_state || '.'
      when 'legal' then 'Verificirana besplatna pravna pomoć u ' || v_sub.city || ', okrug ' || v_county || ', ' || v_state || '.'
      when 'newcomer' then 'Verificirana podrška za novopridošle i porodice u ' || v_sub.city || ', ' || v_state || '.'
      else 'Verificirana povjerljiva podrška za oporavak u ' || v_sub.city || ', ' || v_state || '.'
    end,
    case when v_sub.no_id_required then 'Lični dokument nije potreban.' else 'Provjerite službeni izvor za potrebne dokumente.' end,
    jsonb_build_array(
      case when v_sub.phone is not null then 'Pozovite ' || v_sub.phone || ' za potvrdu.' else 'Posjetite ' || v_addr end,
      'Radno vrijeme: ' || v_hours
    )
  ),
  (
    v_res_id,
    'bn',
    v_sub.org_name,
    case v_sub.category
      when 'food' then v_sub.city || ', ' || v_county || ' কাউন্টি (' || v_state || ')-এ যাচাইকৃত বিনামূল্যে খাদ্য সহায়তা।'
      when 'housing' then v_sub.city || ', ' || v_county || ' কাউন্টি (' || v_state || ')-এ যাচাইকৃত আশ্রয় ও আবাসন সহায়তা।'
      when 'health' then v_sub.city || ', ' || v_county || ' কাউন্টি (' || v_state || ')-এ যাচাইকৃত বিনামূল্যে বা স্বল্পমূল্যের স্বাস্থ্যসেবা।'
      when 'legal' then v_sub.city || ', ' || v_county || ' কাউন্টি (' || v_state || ')-এ যাচাইকৃত বিনামূল্যে আইনি সহায়তা।'
      when 'newcomer' then v_sub.city || ', ' || v_county || ' কাউন্টি (' || v_state || ')-এ নবাগত ও পরিবারের জন্য যাচাইকৃত সহায়তা।'
      else v_sub.city || ', ' || v_county || ' কাউন্টি (' || v_state || ')-এ যাচাইকৃত গোপনীয় পুনরুদ্ধার সহায়তা।'
    end,
    case when v_sub.no_id_required then 'কোনো আইডি প্রয়োজন নেই।' else 'প্রয়োজনীয় কাগজপত্রের জন্য অফিসিয়াল উৎস দেখুন।' end,
    jsonb_build_array(
      case when v_sub.phone is not null then 'নিশ্চিত করতে ' || v_sub.phone || ' নম্বরে কল করুন।' else 'ঠিকানা: ' || v_addr end,
      'সময়সূচি: ' || v_hours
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
      || ' [auto-translated 5 langs]'
  );

  return v_res_id;
end;
$$;

grant execute on function public.approve_submission(bigint, double precision, double precision, boolean, boolean) to authenticated;
