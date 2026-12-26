# FirstHelp Autonomous Ingestion & Freshness Worker

FirstHelp runs background ingestion and link-health maintenance at **$0.00/month** on AWS Amplify Gen 3 using the shared engine in [src/lib/ingestionWorker.ts](../src/lib/ingestionWorker.ts).

## Jobs Executed Per Sweep
1. **`feeds`:** Polls active `social_feed_sources` (Bluesky public AT-Protocol feeds & allowlisted civic RSS), extracts structured fields (`captionParser.ts`), screens out scams (`autoModerator.ts`), and queues unique posts into `ingestion_submissions` (`external_post_id` dedup).
2. **`links`:** Runs SSRF-safe HTTPS `HEAD` checks on a rotating batch of 12 verified `source_url` links, flagging confirmed `404`/`410` URLs into `content_reports` and the Verifier Freshness Radar.
3. **`irs_hud`:** Rotates through HUD High-Need states (`MS, WV, LA, AL, TX, PA, OH, NM, AR, TN, MD, MI`) every 6 hours against the public IRS 501(c)(3) Exempt Organizations registry, queueing unindexed local nonprofits with verified EINs for human review.

Every run records an auditable summary in `public.worker_runs` (visible on `/sources` and `/verify`) and revalidates the cached directory bundle.

## Triggering (Zero Extra Cost)
- **Scheduled ($0/mo):** `.github/workflows/ingest-worker.yml` invokes `POST /api/workers/ingest` every 6 hours with `Authorization: Bearer <WORKER_CRON_SECRET>`.
  - Set the secret on Amplify once: `aws amplifygen3 var set WORKER_CRON_SECRET --secret -e preview`
  - Add matching GitHub repo variable `FIRSTHELP_APP_URL` and secret `WORKER_CRON_SECRET`.
- **On-Demand (Live Demo):** Signed-in `verifier` or `admin` users can click **Run worker sweep** directly in `/verify`.
- **Optional AWS Lambda Scale-Out:** `runIngestionWorker({ backendUrl, triggerSource: "cron_schedule" })` uses AWS SigV4 (`fromNodeProviderChain()`) with zero database passwords, so it can be wrapped directly in an AWS Lambda + EventBridge Scheduler rule if scaling past 10,000+ listings.
