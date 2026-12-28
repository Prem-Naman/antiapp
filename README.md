# AntiApp

> **One job. Then boom.**  
> Type one sentence in English or Hinglish, get a tiny shared mini-app (**Bill Split**, **Quick Vote**, or **Event RSVP**), share the link or QR code, and watch it annihilate itself when the job is done.

**Live Demo:** https://antiapp-lake.vercel.app/

No install. No login. No leftover clutter.

## Stack

- **Next.js 15 (App Router)** + **TypeScript** + **Tailwind CSS v4**
- **Zod** for strict server-side JSON & API validation
- **Supabase Postgres** (RLS enabled with zero public policies; server-only service role key)
- **Gemini 3.5 Flash-Lite** (`POST /api/generate`) for English, Hindi & Hinglish sentence-to-JSON parsing
- **Light Neo-Brutalist UI** + synced Web Audio SFX (**Blast**, **Black Hole**, **Glitch Wipe**)

## Security Architecture

- The browser **never** calls Supabase or Gemini directly — everything flows through Next.js API routes.
- Long **16-character URL-safe random IDs** for apps.
- Creator and entry keys are generated server-side and stored only as **HMAC-SHA256 hashes** (`creator_key_hash`, `entry_key_hash`).
- Secret creator admin links pass the key via a **`#k=...` hash fragment**, which browsers never send to server logs or `Referer` headers.
- Server-side rate limiting uses a Supabase-backed `rate_limits` table keyed by hashed client IP.
- On annihilation (manual Destroy, all bill shares confirmed, or expiry), all `entries` are deleted and `title`, `config` (including UPI ID), and `creator_key_hash` are wiped to `NULL`. Only `id`, `status = 'annihilated'`, `annihilated_at`, and the non-sensitive `destroy_style` enum remain so open viewers play the matching exit animation.

## Setup (Local)

1. **Install dependencies** (already done if cloned/built here):
   ```bash
   npm install
   ```

2. **Create a Supabase project** at https://supabase.com
   - Open **SQL Editor** and run the full contents of [`supabase/schema.sql`](./supabase/schema.sql).
   - *(Optional)* Enable **pg_cron** in Dashboard → Database → Extensions and uncomment the bottom block of `supabase/schema.sql` to automatically wipe expired apps every 5 minutes.
   - Go to **Project Settings → API** and copy:
     - `Project URL` → `SUPABASE_URL`
     - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY`

3. **Configure `.env.local`** (copied from `.env.example`):
   ```env
   SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
   GEMINI_API_KEY=your_gemini_api_key
   GEMINI_MODEL=gemini-3.5-flash-lite
   CRON_SECRET=replace_with_a_long_random_secret
   APP_HASH_SALT=replace_with_a_long_random_salt
   ```

4. **Run the dev server**:
   ```bash
   npm run dev
   ```
   Open http://localhost:3000.

## API Routes

| Route | Purpose |
| --- | --- |
| `POST /api/generate` | Turns an English/Hindi/Hinglish sentence into validated draft JSON |
| `POST /api/apps` | Creates a mini-app, returns `id`, `shareUrl`, `adminUrl` (`#k=...`), and `creatorKey` |
| `GET /api/apps/[id]` | Returns live state (lazily annihilates if expired) or `annihilated` tombstone |
| `DELETE /api/apps/[id]` | Destroys the app (requires `x-creator-key`) |
| `POST /api/apps/[id]/entries` | Submits or updates a bill-split mark-paid, vote, or RSVP |
| `POST /api/apps/[id]/confirm` | Creator-only bill-split confirmation (auto-annihilates if all confirmed) |
| `GET/POST /api/cleanup` | Protected by `Authorization: Bearer <CRON_SECRET>`, wipes expired apps |

## Deploy to Vercel

1. Push this repo to GitHub (`.env.local` is gitignored).
2. Import the repo into [Vercel](https://vercel.com).
3. Add all environment variables from `.env.example` (generate fresh random values for `CRON_SECRET` and `APP_HASH_SALT`).
4. Deploy. `vercel.json` schedules `/api/cleanup` daily; note that Vercel Hobby limits cron frequency to once per day, while Supabase `pg_cron` can run every 5 minutes and lazy expiry checks guarantee expired apps never open regardless.

## Hackathon Demo Flow

1. On `/` click one of the **English or Hinglish sample chips** (or ask a judge for a split/vote/RSVP).
2. Pick **2 min DEMO** timer + choose **Blast**, **Black Hole**, or **Glitch Wipe** (click **Preview**!).
3. Launch → show the big **QR code** so judges scan & join on their phones.
4. Watch live votes/RSVPs/payments update every 1.5 seconds.
5. Hit **Destroy App** → every phone plays the synced annihilation animation and locks to **"Annihilated."**
