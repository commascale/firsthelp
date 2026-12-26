# FirstHelp (Working Name) — Multilingual Community Help Hub

Built for the **AWS Builder Center "Amplify Your Ideas" Hackathon** (`#social-good`).

An anonymous, mobile-first, 5-language community help hub anchored in **Metro Detroit / Southeast Michigan** (Wayne, Oakland, and Macomb counties), helping newcomers and residents in crisis find **56 verified local services** — **no login required to browse**.

## AWS Agent Toolkit Proof

This project was scaffolded, configured, and deployed using the official **AWS Agent Toolkit `aws-amplify` (v3) skill**.  
Full installation & verification proof: [docs/AMPLIFY_SKILL_PROOF.md](./docs/AMPLIFY_SKILL_PROOF.md)

## Architecture (AWS Amplify Gen 3)

- **Frontend:** Next.js 16 (App Router, TypeScript, Tailwind CSS) with ISR-cached server-side bundle loading (`get_hub_bundle()`), 0ms 5-language switching (**English, Arabic RTL, Spanish, Bosnian, Bengali**), lazy-loaded interactive Metro Detroit OpenStreetMap view, 1-page printable newcomer packet (`/guide`), survivor-safe Quick Exit, and deterministic crisis pinning (`911`, `988`, `SAMHSA`, `National DV Hotline`).
- **Database:** Amplify Gen 3 **Serverless PostgreSQL 17** (`migrations/*.sql`) with **strict least-privilege Row-Level Security (RLS)**, `SECURITY INVOKER` cross-language + ZIP-code universal search RPC (`public.universal_search`), and atomic verifier publishing (`public.approve_submission`).
- **Authentication & Authorization:** Amplify Gen 3 **Better Auth** protects **both** community posting (`/submit`) and verifier moderation (`/verify`). New accounts default to `contributor` (blocked from self-escalation by RLS + column grants); administrators promote trusted nonprofit verifiers via `aws amplifygen3 db query`. Help-seekers remain 100% anonymous.

## Local Setup (5 Steps)

1. **Prerequisites:** Node.js 22.12+, Docker (for local Postgres + Better Auth), and AWS CLI v2 (`>= 2.44`).
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Install the AWS Agent Toolkit Amplify skill:**
   ```bash
   aws agent-toolkit add-skill --skill-name aws-amplify
   ```
4. **Run the full local Amplify Gen 3 stack (Postgres 17 + migrations + Better Auth + Next.js dev server):**
   ```bash
   aws amplifygen3 local run
   ```
5. **Deploy to AWS Amplify Gen 3 preview (`us-east-2`):**
   ```bash
   aws amplifygen3 deploy
   ```

### Promoting a Verified Nonprofit Moderator (Admin-Only)

```bash
aws amplifygen3 db query "update public.verifier_profiles set role = 'verifier' where user_id = '<USER_ID>'" --env preview
```

## License

MIT — see [LICENSE](./LICENSE).
