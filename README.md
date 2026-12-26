# FirstHelp (Working Name) — Multilingual Community Help Hub

Built for the **AWS Builder Center "Amplify Your Ideas" Hackathon** (`#social-good`).

An anonymous, mobile-first, 5-language community help hub anchored in **Metro Detroit / Southeast Michigan** (Wayne, Oakland, and Macomb counties), helping newcomers and residents in crisis find free, verified local help — **no login required**.

## AWS Agent Toolkit Proof

This project was scaffolded, configured, and deployed using the official **AWS Agent Toolkit `aws-amplify` (v3) skill**.  
Full installation & verification proof: [docs/AMPLIFY_SKILL_PROOF.md](./docs/AMPLIFY_SKILL_PROOF.md)

## Architecture (AWS Amplify Gen 3 — Basic $0 Free Tier)

- **Frontend:** Next.js 16 (App Router, TypeScript, Tailwind CSS) with instant 5-language switching (**English, Arabic RTL, Spanish, Bosnian, Bengali**) and deterministic crisis safety pinning (`911`, `988`, `SAMHSA`, `National DV Hotline`).
- **Database:** Amplify Gen 3 **Serverless PostgreSQL 17** (`migrations/*.sql`) with **Row-Level Security (RLS)** and PostgREST Data API (`@aws-amplifygen3/backend-client-js`).
- **Translations:** Pre-cached in `public.resource_translations` and `public.starter_path_translations` so multilingual browsing costs **$0/view**.
- **Auth:** Amplify Gen 3 **Better Auth** exclusively for the **Community & Nonprofit Verifier Portal** (`/verify`) — help-seekers remain 100% anonymous.

## Local Setup (5 Steps)

1. **Prerequisites:** Node.js 22.12+, Docker (for local Postgres + Better Auth), and AWS CLI v2 (`>= 2.44`).
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Install the AWS Agent Toolkit Amplify skill (optional for contributors):**
   ```bash
   aws agent-toolkit add-skill --skill-name aws-amplify
   ```
4. **Run the full local Amplify Gen 3 stack (Postgres 17 + migrations + Better Auth + Next.js dev server):**
   ```bash
   aws amplifygen3 local run
   ```
5. **Deploy to AWS Amplify Gen 3 preview (`us-east-2`, Basic $0 Free Tier):**
   ```bash
   aws amplifygen3 deploy
   ```

## License

MIT — see [LICENSE](./LICENSE).
