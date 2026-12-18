# Deploy the site + live leaderboard (all free, ~10 minutes)

**Current deployment:** Cloudflare Pages project `ai-agent-wrapped` at https://ai-agent-wrapped.pages.dev, KV namespace `wrapped-board` (id `9effc824b39246ad8a49ef68e4e7b7f4`) bound as `BOARD`. Static mirror: https://1uprish.github.io/ai-agent-wrapped/.

> Direct-upload note: when deploying a worker built with `wrangler pages functions build functions --outdir dist`, rename the emitted worker file to `dist/_worker.js` before `wrangler pages deploy dist --project-name ai-agent-wrapped --branch main`. Bind KV in the Pages project settings (variable `BOARD`) and redeploy.

The public site is plain static files (`index.html`, `leaderboard.html`, `builds/`, docs) plus two tiny serverless functions in `functions/api/` for the **Hall of Tokens** leaderboard. We use **Cloudflare Pages + Workers KV** because it is free, needs no extra database account, and auto-detects `functions/` in this repo. Any static host works for the page itself; only the leaderboard needs the functions.

## 1. Static site (works anywhere)

- **GitHub Pages** (free): repo Settings → Pages → deploy from branch `main`, folder `/` → `https://<user>.github.io/ai-agent-wrapped/`.
- **Cloudflare Pages** (free): Workers & Pages → Create → Pages → Connect to Git → pick this repo → Framework preset **None** → Build command *(empty)* → Build output directory `/` → Deploy.
- **Vercel / Netlify** (free tiers): import the repo as a static site with no build command and output `/`.

On a hosted copy the hero always shows the bundled **SAMPLE_DECK**; each visitor's real wrapped opens locally after the prompt runs.

## 2. Live leaderboard (Cloudflare Pages Functions + KV)

1. Cloudflare dashboard → **Storage & Databases → KV → Create namespace**, name it `wrapped-board`.
2. Your Pages project → **Settings → Bindings → Add → KV namespace**:
   - Variable name: `BOARD`
   - KV namespace: `wrapped-board`
   - Add for Production (and Preview if you like), then **re-deploy**.
3. That's it. The endpoints are already in the repo:
   - `GET /api/board` → `{ live: true, entries: [{ name, tokens, sessions, active_days, top_tool, top_model, persona }], updated: "YYYY-MM-DD" }`
   - `POST /api/score` → body `{ name, x_handle, tokens, sessions, active_days, top_tool, top_model, persona }` → `{ ok: true, rank, total, entry, updated }` (`x_handle` optional; when set, `name` is stored as `@handle` and linked on the board)
   - CORS is `*` so the local deck can post; scores are self-reported, public, bragging rights only. `BOARD` stores up to 200 entries, deduped by lowercase handle/X username (higher token count wins).
4. `leaderboard.html` automatically fetches `/api/board` when served over http(s). If the endpoint is missing or empty, it keeps the bundled demo roster (`data/leaderboard.json`), clearly labelled **Demo roster**.

## 3. Turn on “Post to board” inside every generated deck

The deck is a standalone local HTML file, so it needs your public site's origin baked in:

1. Put your deployed URL in `config/leaderboard.json`:
   ```json
   { "api_base": "https://<your-project>.pages.dev", "max_entries": 200 }
   ```
2. Commit + push. New runs of the prompt read this config in `render_arcade.py` and add a **Leaderboard handle → Post to board** row to the Share slide; posting sends only the score card to `<api_base>/api/score`.
3. Without `api_base` the row is hidden and the deck stays 100 % offline.

Override for a one-off render with `WRAPPED_API_BASE=https://... python3 render_arcade.py --data data/wrapped.json --out arcade-wrapped.html`.
