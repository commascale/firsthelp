# FirstHelp — National 10-Language Community Help Hub

Built for the **AWS Builder Center "Amplify Your Ideas" Hackathon** (`#social-good`).

**FirstHelp** is a free, anonymous, mobile-first, **10-language** community help directory covering **100% of U.S. counties** across **all 50 states + DC** — built on **AWS Amplify Gen 3** at **`$0.00/month`**.

- **Live Production App:** `https://firsthelp.amplify.app`
- **No login, no ID, and no tracking required to browse.**
- **3,587 verified services** (+4 national 24/7 crisis lines) across **51 jurisdictions**, **3,177 county/equivalent areas (100% of U.S. counties)**, **3,338 municipalities**, and **3,443 ZIP codes**.
- **2,519 HUD High-Need priority listings (70.2%)** weighted toward Qualified Census Tracts (QCTs), Persistent Poverty Counties (Mississippi Delta, Appalachia, Southwest Border, Central Valley, Rust Belt, Tribal corridors), and high-CoC metros.
- **3,108 IRS 501(c)(3) EIN-verified nonprofits** (sourced from official `irs.gov/pub/irs-soi` EO BMF + ProPublica API) and **323+ official HRSA Federally Qualified Health Centers** (`data.hrsa.gov`) with verified direct phone numbers and websites.
- **10 Full Languages (`$0/view`):** **English (`en`), Español (`es`), العربية (`ar`, full RTL), 中文 (`zh`), Tiếng Việt (`vi`), ไทย (`th`), Kreyòl (`ht`), اردو (`ur`, full RTL), বাংলা (`bn`), and Bosanski (`bs`)** — backed by **35,870 pre-cached translations** (`3,587 × 10`) in PostgreSQL 17, plus automatic 10-language generation inside PostgreSQL whenever a new community flyer is approved.
- **Automatic Surrounding-Area Radius & Fuzzy Typo Search:** Typing any U.S. city or 5-digit ZIP (even with typos like `Detriot`, `Dearbourn`, `sheltr`, `pantrie`, or `imigration`) auto-corrects via PostgreSQL `pg_trgm` + `fuzzystrmatch` + `unaccent`, resolves the city/ZIP centroid, and returns surrounding municipalities sorted by Haversine mile distance with 1-tap `10 mi · 25 mi · 50 mi · Exact city` pills.

## AWS Agent Toolkit Proof

This project was scaffolded, migrated, secured, and deployed using the official **AWS Agent Toolkit `aws-amplify` (v3) skill**.  
Full CLI installation and verification proof: [docs/AMPLIFY_SKILL_PROOF.md](./docs/AMPLIFY_SKILL_PROOF.md)

## System Architecture (`$0.00/month` on AWS Amplify Gen 3 Basic Plan)

```mermaid
flowchart LR
  User["Resident / Caseworker\n(10 Languages · AR & UR RTL)\nAnonymous · Offline PWA · Voice"] -->|"HTTPS · CloudFront Geo Headers\nManaged WAF"| Next["AWS Amplify Gen 3\nNext.js 16 App Router (SSR)\n284 KB HTML (33 KB gzip)"]
  Embed["Libraries / Cities / Faith Centers\n1-Line /embed Widget & 211 HSDS API"] --> Next

  Next -->|"get_hub_bundle + CDN /api/facets\nquery_directory_resources (Haversine Radius)\nuniversal_search (pg_trgm + Levenshtein)"| PG["Amplify Gen 3\nServerless PostgreSQL 17\n35,870 Translations · 25 Migrations\n0 db lint warnings"]
  Next -->|"Better Auth JWT"| Auth["Amplify Gen 3 Better Auth\n(/submit & /verify RBAC)"]
  Next -->|"AWS SigV4 service_role\n(zero static secret keys)"| PG

  Cron["GitHub Actions Cron\nEvery 6 Hours ($0/mo)"] -->|"Bearer WORKER_CRON_SECRET"| Worker["POST /api/workers/ingest\n1. Bluesky + HUD/Civic RSS\n2. SSRF-Safe Dead-Link Sweeper\n3. 50-State IRS 501(c)(3) HUD Sweep"]
  Worker -->|"SigV4 service_role\n-> pending queue"| PG

  Resident["Resident 'Report' Flag"] -->|"POST /api/moderation/report\n(SSRF-safe HEAD + risk score)"| AutoMod["Auto-Moderation Engine\nwatch / escalate / auto-pause"]
  AutoMod -->|"SigV4 service_role"| PG
```

## Core Capabilities

| Capability | Implementation |
| :--- | :--- |
| **Anonymous Crisis-First UX** | 24/7 pinned `911 / 988 / SAMHSA / DV` crisis strip (auto-elevates on crisis keywords), zero login/ID/tracking required, and confidential domestic-violence shelter coordinate suppression. |
| **Fast Nationwide Discovery & Fuzzy Radius Search** | `284 KB` (`33 KB` gzip) SSR first load with CloudFront viewer geo preloading and CDN-cached `/api/facets`; PostgreSQL 17 `pg_trgm` + `fuzzystrmatch` (Levenshtein) + `unaccent` typo-tolerant search; volume-weighted location-first type-ahead; automatic **25-mile surrounding-area Haversine radius** (`10 / 25 / 50 mi / Exact city`); privacy-first 1-tap **Near Me**; and a 60 FPS zoom-clustered Leaflet Canvas map (`NationalResourceMap`). |
| **10 Languages + RTL + Voice + Offline** | Instant switching across `EN / ES / AR (RTL) / ZH / VI / TH / HT / UR (RTL) / BN / BS` (with `preload: false` on non-Latin fonts so English first load pays zero font penalty), 10-language **Voice Read-Aloud** (`Web Speech API`), **1-Tap Save Offline County Pack** for Airplane Mode / zero-signal emergencies, and anonymous device-only **My Help Plan**. |
| **Bridging the Digital Divide** | Printable **1-Page Personalized Help Plan**, **Neighborhood QR Poster** (`/guide?mode=poster`), and **8-Tab Scissor-Cut Tear-Off Bulletin Flyer** (`/guide?mode=tearoff`) for laundromats, clinics, and bus stops. |
| **Civic Infrastructure** | 1-line **Embeddable County Widget** (`/embed?states=MS&counties=Hinds`), live embed code builder on `/sources`, subscribeable `/api/calendar.ics` feed, and CORS-enabled **Open Data API** (`/api/public/resources?format=json\|geojson\|hsds` — Open Referral 211 HSDS v3 compatible). |
| **Autonomous `$0` Workers & Moderation** | Scheduled 6-hour worker (`/api/workers/ingest` via [`.github/workflows/ingest-worker.yml`](./.github/workflows/ingest-worker.yml)) scanning live Bluesky/HUD RSS feeds, sweeping dead links, and rotating through HUD High-Need states for new IRS 501(c)(3) nonprofits; tiered **Auto-Moderation Engine** (`/api/moderation/report`); region-scoped verifier portal (`/verify`) with mandatory sensitive-listing safety checklists, live operational status toggles, and automatic 10-language publishing. |

## Strict Security & Privacy Model

- **Zero `db lint` warnings** across all **25 SQL migrations** (`aws amplifygen3 db lint`).
- **Least-Privilege Row-Level Security (RLS)** on every table; private PII tables (`content_reports`, `volunteer_signups`) return `HTTP 401` to anonymous reads.
- **Zero Static Secret Keys:** Server-side moderation and ingestion workers authenticate to Serverless PostgreSQL via **AWS SigV4 (`fromNodeProviderChain()`)** using Amplify Gen 3's scoped deployment role (`amplifygen3:Connect`).
- **Strict CSP & Framing Isolation:** `X-Frame-Options: DENY` + `frame-ancestors 'none'` everywhere except `/embed` (`frame-ancestors https:`), `Permissions-Policy: geolocation=(self)`, and SSRF validation blocking private/link-local IPs on all outbound URL checks.

## Local Setup & Deployment

1. **Prerequisites:** Node.js `22.12+`, Docker (for local Postgres + Better Auth), and AWS CLI v2 (`>= 2.44`).
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Install the AWS Agent Toolkit Amplify skill:**
   ```bash
   aws agent-toolkit add-skill --skill-name aws-amplify
   ```
4. **Run the full local Amplify Gen 3 stack (Postgres 17 + 25 migrations + Better Auth + Next.js):**
   ```bash
   aws amplifygen3 local run
   ```
5. **Deploy to AWS Amplify Gen 3 (`us-east-2`):**
   ```bash
   aws amplifygen3 deploy --env preview
   ```
6. **Enable the `$0/mo` 6-hour scheduled worker:**
   - Set `WORKER_CRON_SECRET` in Amplify: `openssl rand -hex 32 | aws amplifygen3 var set WORKER_CRON_SECRET --secret -e production`
   - Set GitHub Actions variable `FIRSTHELP_APP_URL` and secret `WORKER_CRON_SECRET` — [`.github/workflows/ingest-worker.yml`](./.github/workflows/ingest-worker.yml) handles the rest automatically.

## License

MIT — see [LICENSE](./LICENSE).
