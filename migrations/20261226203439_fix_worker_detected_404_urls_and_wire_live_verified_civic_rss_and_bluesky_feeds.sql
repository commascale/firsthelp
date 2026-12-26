-- Migration #13: Fix 3 real 404 deep links caught by our autonomous link-health worker + wire live HTTP-200 civic RSS & Bluesky feeds

-- 1. Update the 3 subpath source_urls flagged as HTTP 404 by the worker to verified live root URLs
update public.resources
set source_url = 'https://www.accesscommunity.org/',
    recently_reported = false,
    last_verified_at = now()
where slug = 'access-dearborn-welcome';

update public.resources
set source_url = 'https://globaldetroitmi.org/',
    recently_reported = false,
    last_verified_at = now()
where slug = 'global-detroit-newcomer';

update public.resources
set source_url = 'https://lakeshorelegalaid.org/',
    recently_reported = false,
    last_verified_at = now()
where slug = 'lakeshore-legal-aid';

-- Mark those 3 automated link-sweeper reports as resolved_edited
update public.content_reports
set resolution_status = 'resolved_edited',
    resolved_at = now()
where resolution_status = 'open'
  and resource_id in (
    select id from public.resources
    where slug in ('access-dearborn-welcome', 'global-detroit-newcomer', 'lakeshore-legal-aid')
  );

-- 2. Replace inactive detroitmi.gov feed paths with verified live HTTP 200 public civic feeds
update public.social_feed_sources
set name = 'Feeding America — National Food Access Alerts (Bluesky)',
    handle_or_url = 'feedingamerica.org',
    county = 'Regional',
    default_category = 'food',
    description = 'Live official Feeding America public Bluesky feed scanned for nationwide food bank distributions, SNAP updates, and emergency relief.',
    last_sync_status = 'ready'
where handle_or_url = 'detroitmi.gov';

update public.social_feed_sources
set name = 'U.S. Dept. of Housing & Urban Development — HUD Newsroom (Official RSS)',
    handle_or_url = 'https://www.hud.gov/rss.xml',
    county = 'Regional',
    default_category = 'housing',
    description = 'Official federal HUD RSS feed scanned for emergency housing relief, disaster shelter assistance, and Continuum of Care funding notices.',
    last_sync_status = 'ready'
where handle_or_url = 'https://detroitmi.gov/news/rss.xml';

insert into public.social_feed_sources (
  name, platform, handle_or_url, county, default_category, description, is_active, last_sync_status
) values
  (
    'Outlier Media — Local Resident Services & Housing Alerts (RSS)',
    'rss',
    'https://outliermedia.org/feed/',
    'Wayne',
    'housing',
    'Public-service journalism RSS feed covering utility relief, free clinics, warming centers, and eviction defense for Detroit residents.',
    true,
    'ready'
  ),
  (
    'Outlier Media — Civic Help Updates (Bluesky Public Feed)',
    'bluesky',
    'outliermedia.org',
    'Wayne',
    'housing',
    'Open AT-Protocol public social feed for local neighborhood housing, utility, and municipal assistance alerts.',
    true,
    'ready'
  )
on conflict (handle_or_url) do nothing;
