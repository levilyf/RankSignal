# Hosting RankSignal on Cloudflare (Frontend + Backend)

RankSignal is configured for **Cloudflare Workers with Static Assets** (`wrangler.jsonc` + `worker.ts`), so both the React/Vite frontend (`dist/`) and the `/api/*` Gemini backend deploy together as a single full-stack Cloudflare Worker on the same origin.

## Option 1: Deploy via Wrangler CLI

1. Install dependencies and authenticate with Cloudflare:
   ```bash
   npm install
   npx wrangler login
   ```
2. Set your server-side AI keys as encrypted Cloudflare Worker secrets (Gemini and/or NVIDIA NIM for Nemotron, MiniMax, DeepSeek):
   ```bash
   npx wrangler secret put GEMINI_API_KEY
   npx wrangler secret put NVIDIA_API_KEY
   ```
3. Build the frontend and deploy both frontend + backend:
   ```bash
   npm run cf:deploy
   ```

## Option 2: Auto-Deploy from GitHub (Cloudflare Dashboard)

1. Push this repository to GitHub.
2. In **Cloudflare Dashboard → Workers & Pages → Create → Workers → Import a repository**, select your repo.
3. Configure:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
4. Under **Settings → Variables and Secrets**, add an encrypted secret named `GEMINI_API_KEY`.

## Local Preview with Wrangler

Copy `.dev.vars.example` to `.dev.vars`, add your `GEMINI_API_KEY`, then run:

```bash
npm run cf:dev
```

## Enable Daily Midnight Cron Monitoring & Persistent KV

RankSignal’s `wrangler.jsonc` includes `"triggers": { "crons": ["5,35 * * * *"] }`, which triggers `worker.ts`'s `scheduled()` handler at `:05` and `:35` past every hour so each paid workspace automatically executes its daily run at **12:00 AM in its chosen timezone** (including half-hour zones such as `Asia/Kolkata`).

To persist billing entitlements, monthly quotas, and daily workspace schedule locks across Worker isolates, bind a Cloudflare KV namespace named `BILLING_KV` in `wrangler.jsonc` or the Cloudflare Dashboard (**Workers & Pages → Settings → Bindings**).

## Enable Google Sign-In on Your Cloudflare Domain

After deploying, open **Firebase Console → Authentication → Settings → Authorized domains** and add your Cloudflare domain (for example, `ranksignal.<your-subdomain>.workers.dev` or your custom domain) so Google Sign-In popups work on production.
