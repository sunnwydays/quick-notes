# Muse API: REST endpoints for Dash

A thin, zero-dependency REST API under `api/` on Vercel so **Meta Muse** can read and write Dash notes, check off tasks, move notes to/from Back burner, and check schedules at `https://dash-notes.vercel.app/api/...` using a static Bearer token.

Dash itself keeps syncing straight to Supabase and working offline with no changes to its architecture. Claude, Tasker, MCP, and OAuth are out of scope—we confirmed directly with Muse that plain REST + a static Bearer token is the simplest, preferred setup for a single-user personal app on Vercel.

## Muse requirements & constraints

Verified directly with Muse before writing this plan:

- **Fixed at setup:** host (`https://dash-notes.vercel.app`), scheme (`https` on port `443`), and auth placement (`Authorization: Bearer <key>`) cannot be edited after Muse creates the link without redoing setup and re-entering the key.
- **Publicly reachable:** no Vercel Deployment Protection or SSO wall in front of `/api/*`.
- **No redirects:** Muse's client refuses to follow redirects on authenticated endpoints, so serve every route directly on `https://dash-notes.vercel.app/api/...` with no trailing-slash or domain redirects.
- **Auth & onboarding flow:** Muse reads a markdown guide (`docs/api.md`)—not the key—then starts secure setup for provider `dash-notes`, host `dash-notes.vercel.app`, Bearer auth, and sends a hosted entry link. The key lands in Muse's Secure Credentials Store (surrogate token proxy), never in chat or files. Muse scaffolds its own helper, verifies with a harmless read (`GET /api/notes?limit=1` is the first real proof the key works), and documents verified operations for future sessions.

## Decisions already made

| Decision | Choice | Why |
| --- | --- | --- |
| Transport | Plain REST under `api/` on Vercel, zero dependencies, CommonJS | No `package.json`, no build step, no MCP session/protocol boilerplate. Muse reads `docs/api.md` and wraps the endpoints directly. |
| Shared core | `api/_lib/dash.js` | Underscore prefix inside `api/` prevents Vercel from exposing it as a serverless function or serving it as a public static file. Keeps total serverless functions at 5 (well under Vercel Hobby's 12-function limit). |
| Auth | Static revocable Bearer keys in `DASH_API_KEYS` (`name:token`, comma-separated), compared with `crypto.timingSafeEqual` | Missing or wrong key returns `401`. Each caller gets its own long random key so one can be revoked alone. Never commit, print, or log keys. |
| Supabase | Plain `fetch` against `https://zcsfiovwomnkdhnfkoqk.supabase.co/rest/v1` using `SUPABASE_SECRET_KEY` + `DASH_USER_ID` | The secret key bypasses RLS, so every query, insert, and update must explicitly filter/set `user_id = DASH_USER_ID` and touch only `qn_entries` and `qn_categories`. |
| Time zone | `DASH_TIMEZONE` env var, set to `America/Toronto` | Vercel runs on UTC, so `"today"` / `"tomorrow"` and schedule day resolution must use Toronto time. |
| Reusing Dash logic | Dual-mode exports on `autofile.js` and `schedule.js` (same pattern as `plan-engine.js`) | Reuses folder picking and schedule parsing directly instead of copying them, while keeping plain `<script>` tags working in the browser. |
| Browser offline cache | Bypass `/api/` in `sw.js` | Service worker currently intercepts all same-origin `GET` requests; API responses must never be cached. |

### Category access matrix

| Category | Read (`GET /api/notes`) | Write (`POST /api/notes`) | Complete (`complete`) | Move (`move`) |
| --- | --- | --- | --- | --- |
| `Todo` | Yes (supports `openOnly`) | Yes (line cap, dedup/similarity) | Yes | To `Back burner` |
| `Working on` | Yes | Yes (line cap, dedup/similarity) | Yes | To `Back burner` |
| `Back burner` | Yes | Yes (line cap, dedup/similarity) | Yes | To `Working on` |
| `Buy`, `Bring` | Yes | Yes (line cap, dedup/similarity) | Yes | No |
| Live user projects (`qn_categories`, `deleted_at is null`) | Yes | Yes (line cap, dedup/similarity) | Yes | No |
| `Journal` | **No** (write-only) | Yes (single multi-line note, no similarity check) | No | No |
| `Discord` | **No** (excluded by default) | **No** (blocked for now) | No | No |
| `Schedule` | **No** (use `GET /api/schedule`) | No | No | No |
| `HIDDEN_CATEGORIES` (`Transfer 1`–`3`, `Plan week`, `Plan template`, `Plan goals`) | **No** | No | No | No |

Notes on `Discord`: `discord/DashSender.plugin.js` automatically sends live `Discord` notes as real Discord DMs from Sunny's account after 2 minutes. To avoid an autonomous agent sending messages unintentionally (e.g. from ambiguous wording or prompt injection), `Discord` writes are blocked for v1 behind a single easy-to-flip config flag (e.g. `ALLOW_DISCORD_WRITE = false`) for later. `Discord` is also excluded from `autofile.js` when called by the API so `"dm alex ..."` falls through to `Todo` instead of failing or queuing a DM.

`Plan week` is never exposed directly, though `GET /api/notes` may read it internally only to compute whether a `Todo` is already scheduled (`scheduled`) when handling `openOnly`.

## API endpoints

All endpoints require `Authorization: Bearer <token>`, return JSON, and use consistent error bodies: `{ "error": "..." }` with appropriate status codes (`400`, `401`, `403`, `404`, `405`, `500`).

### 1. `GET /api/categories`

Returns live categories and projects from `qn_categories` (where `deleted_at is null`), excluding `HIDDEN_CATEGORIES`.

Response:
```json
{
  "categories": [
    {
      "name": "Todo",
      "type": "built-in",
      "readable": true,
      "writable": true,
      "checkable": true,
      "moveTargets": ["Back burner"]
    },
    {
      "name": "Journal",
      "type": "built-in",
      "readable": false,
      "writable": true,
      "checkable": false,
      "moveTargets": []
    }
  ]
}
```

Include `type: "built-in" | "project"`. Keep `Journal` visible with `readable: false, writable: true, checkable: false`. Keep `Schedule` (`readable: false` here, note it's served by `GET /api/schedule`) and `Discord` (`readable: false, writable: false` while blocked) clearly marked or omitted from writable options—either way, never allow writes to them.

### 2. `GET /api/notes`

Returns live notes (`deleted_at is null`), newest first.

Query params:
- `category` (optional): filter to one readable category or live project. Returns `403` for `Journal`, `Schedule`, `Discord`, or hidden categories.
- `search` (optional): case-insensitive substring/word match (all typed words must appear, matching `search.js`).
- `limit` (optional): integer, default `50`, max `200` (e.g. `3` or `5` when reading out top todos).
- `openOnly` (optional boolean): when `true` and filtering/returning `Todo`, keep only unscheduled todos and today's untimed todos (matching `openTodos()` in `schedule.js`).

Never returns `Journal`, `Schedule`, `Discord`, or `HIDDEN_CATEGORIES`.

Response:
```json
{
  "notes": [
    {
      "id": "lq3x9a2k4f",
      "category": "Todo",
      "text": "- call dentist",
      "createdAt": "2026-12-22T17:05:00.000Z",
      "scheduled": null
    }
  ],
  "total": 1
}
```

(`scheduled` is populated for `Todo` notes when available from `Plan week`, or `null`.)

### 3. `POST /api/notes`

Body: `{ "text": "...", "category": "Todo", "force": false }`

- `category` (optional): validated against live writable categories plus `Journal`. Rejects `Discord`, `Schedule`, hidden categories, and unknown categories with `400`/`403`.
- When `category` is omitted, run `autofile.js` against live categories excluding `Schedule` and `Discord` (so default is `Todo`, folder words/cues work, and project names work).
- **`Journal` (write-only):** saves as a single note preserving multi-line text, ensures `- ` prefix, no line splitting, and no similarity dedup.
- **Short lists (all other writable categories):**
  - Split on non-empty lines; **cap at 10 lines per call** (`400` if exceeded).
  - Ensure `- ` prefix on each saved note.
  - Run `stripLead(cat, line)` when `category` is explicit, or `fileNote` + `stripTrailingPeriods(cat, text)` when auto-filed (matching `editor.js`).
  - Timestamp lines 1 ms apart (`base - i`) so newest-first order matches input order (same as `editor.js`).
  - **Exact dedup:** use Dash's `noteKey()` (strip leading `- `, trailing `[.!?,]+`, collapse whitespace, lowercase). Exact matches already live in the target category are silently skipped (and returned in `skipped`), making retries safe/idempotent.
  - **Near-similarity check:** compare normalized meaningful word overlap / containment against live notes in that target category. Unless `force: true`, do not insert near-duplicates; return them under `similar` so Muse can decide whether to skip or re-call with `force: true`.

Response:
```json
{
  "added": [{ "id": "...", "category": "Buy", "text": "- oat milk", "createdAt": "..." }],
  "skipped": [{ "input": "milk", "category": "Buy", "reason": "exact_duplicate" }],
  "similar": [
    {
      "input": "book dentist appointment",
      "category": "Todo",
      "matches": [{ "id": "...", "text": "- call dentist" }]
    }
  ]
}
```

### 4. `POST /api/notes/complete`

Body: `{ "id": "..." }` or `{ "ids": ["...", "..."] }` (**cap 5 IDs per call**; `400` if empty or over cap).

For each ID:
- Verify the row belongs to `DASH_USER_ID`, is live (`deleted_at is null`), and belongs to a checkable category (`Todo`, `Buy`, `Bring`, `Working on`, `Back burner`, or a live project — never `Journal`, `Schedule`, `Discord`, or hidden categories).
- Soft-delete by updating `deleted_at = now`, `updated_at = now`, `deleted_how = 'done'`. (Dash's planner `tickedOff()` in `plan.js` automatically drops linked shelf items when it sees `deleted_how = 'done'`.)

Response: `{ "completed": [...], "errors": [{ "id": "...", "error": "..." }] }`.

### 5. `POST /api/notes/move`

Body: `{ "id": "...", "to": "Back burner" }`

- Enforce Dash's `MOVES` map from `entries.js`:
  - `Todo` → `Back burner`
  - `Working on` → `Back burner`
  - `Back burner` → `Working on`
- Verify the row belongs to `DASH_USER_ID`, is live (`deleted_at is null`), and the move is allowed.
- Soft-delete the old row (`deleted_at = now`, `updated_at = now`, `deleted_how = 'moved'`) and insert a new live copy in `to` (matching `moveEntry()` in `entries.js`, since Dash sync only carries new notes and deletes).

Response: `{ "movedFrom": { "id": "...", "category": "..." }, "note": { "id": "...", "category": "...", "text": "...", "createdAt": "..." } }`.

### 6. `GET /api/schedule`

Query params:
- `date` (optional): `today`, `tomorrow`, or `YYYY-MM-DD`; default `today` in `DASH_TIMEZONE` (`America/Toronto`).
- `days` (optional): integer `1`–`7`, default `1`.

Loads live `Schedule` entries, resolves each entry's day in `DASH_TIMEZONE`, picks the newest entry per requested day, parses it with `parseSchedule` + `blockParts` from `schedule.js`, and returns:

```json
{
  "timezone": "America/Toronto",
  "days": [
    {
      "date": "2026-12-22",
      "heading": "Tue 22 Dec 2026",
      "shelf": ["cut nails"],
      "blocks": [
        {
          "start": 540,
          "end": 600,
          "startTime": "9:00am",
          "endTime": "10:00am",
          "title": "Study 345",
          "first": "",
          "done": "",
          "next": []
        }
      ]
    }
  ]
}
```

## Reusing Dash browser code & pitfalls

Follow `plan-engine.js`'s dual-mode export pattern so plain `<script>` tags keep working in the browser with no build step:

```js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { /* ... */ };
}
```

- **`autofile.js`:** currently reads browser globals `BACK_BURNER`, `BUILT_IN`, `SCHEDULE`, `BULLET`, and `categoryNames()`. Add safe fallback constants when those globals are undefined, and let `folderRules(names)` / `fileNote(line, names)` accept an optional `names` array (defaulting to `categoryNames()` in the browser). Keep browser `Add note` behavior identical.
- **`schedule.js`:** currently registers top-level DOM listeners (`document.addEventListener`, `$('home-schedule')?.addEventListener`). Guard those with `if (typeof document !== 'undefined')` and export pure parsing helpers (`parseSchedule`, `blockParts`, `datedScheduleKey`, `dayWord`, `dayOffset`, `clock`, `timeRange`, `bare`).
- **Critical UTC timezone pitfall:** `scheduleDay(entry)` in `schedule.js` calls `new Date(entry.createdAt)` local getters (`getFullYear`, `getMonth`, `getDate`, `getDay`), which evaluate in **UTC** on Vercel. A schedule saved at 10 PM Toronto time without a dated heading would shift to the next day in UTC. In `api/_lib/dash.js`, convert `createdAt` to `America/Toronto` wall-clock date parts using `Intl.DateTimeFormat('en-CA', { timeZone })` before applying `dayOffset`.
- **Sync compatibility:** match `sync.js` row shapes (`id` via `Date.now().toString(36) + Math.random().toString(36).slice(2, 8)`, ISO timestamps `created_at` / `updated_at`, `deleted_at: null`, `deleted_how: null`, `user_id: DASH_USER_ID`). The Postgres trigger `qn_entries_touch` sets `synced_at` automatically on insert and update.
- **Service worker (`sw.js`):** the `fetch` handler currently intercepts all same-origin `GET` requests. Add `if (new URL(e.request.url).pathname.startsWith('/api/')) return;` and bump `CACHE` (e.g. from `quick-notes-v25` to `quick-notes-v26`).

## Vercel environment variables

Add these in Vercel → project `quick-notes` → Settings → Environment Variables (never commit values to the repo):

| Name | Where to find / generate |
| --- | --- |
| `SUPABASE_SECRET_KEY` | Supabase dashboard → project `job-tracker` → Project Settings → API Keys → Secret key (`sb_secret_...`). |
| `DASH_USER_ID` | Supabase dashboard → Authentication → Users → UUID (or run `node dash.mjs "select distinct user_id from qn_entries"`). |
| `DASH_API_KEYS` | Comma-separated `name:token` pairs, e.g. `muse:<64-char-hex>`. Generate a token with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| `DASH_TIMEZONE` | `America/Toronto` |

## Implementation steps

1. **Dual-export refactors & SW bypass:** update `autofile.js` and `schedule.js` with Node-safe exports/guards (keeping browser behavior unchanged), and bypass `/api/` in `sw.js` (bumping `CACHE`).
2. **Core module & unit tests:** build `api/_lib/dash.js` and `tests/api.test.mjs` covering:
   - Bearer key parsing and `timingSafeEqual` auth (`401` on missing/wrong key)
   - `autofile.js` routing (excluding `Schedule` and `Discord`)
   - exact dedup (`noteKey`) and near-similarity check (skipped for `Journal`)
   - `Journal` write-only enforcement (multi-line preserved, blocked on read/complete/move)
   - `Discord` blocked for writes
   - line cap (10) on `POST /api/notes` and ID cap (5) on `POST /api/notes/complete`
   - `complete` (`deleted_how = 'done'`) and `move` (`MOVES` map, `deleted_how = 'moved'` + new copy)
   - Toronto-timezone schedule day resolution (including late-evening UTC boundary case)
3. **Vercel route handlers:** build the 5 thin handlers calling `api/_lib/dash.js`:
   - `api/categories.js`
   - `api/notes.js`
   - `api/notes/complete.js`
   - `api/notes/move.js`
   - `api/schedule.js`
4. **Docs:**
   - Write `docs/api.md` as a concise, Muse-ready markdown guide (host, auth header, every endpoint with request/response examples, caps, error format, and guidance for Muse to check `GET /api/notes` before adding to short lists so it catches semantic duplicates too).
   - Update `README.md` with a brief section pointing to `docs/api.md` and listing the new files.
5. **Verification:**
   - Run `node --test tests/plan.test.mjs` and `node --test tests/api.test.mjs`.
   - Verify browser **Add note** still files notes correctly.
   - Commit and push to `main` (per `CLAUDE.md`), and confirm Vercel env vars are set.
   - Smoke-test live endpoints against `https://dash-notes.vercel.app`:
     - `401` with missing/wrong Bearer key
     - `GET /api/notes?limit=1`
     - `GET /api/categories`
     - `GET /api/schedule`
     - `POST /api/notes` (confirm the note syncs into Dash, including dedup and similarity response)
     - `POST /api/notes/complete`
     - `POST /api/notes/move`
   - Hand `docs/api.md` (not the key) to Muse, enter the Bearer token in Muse's secure credential prompt, and let Muse run its own read check.

## Later (not in v1)

- Enabling `Discord` writes for Muse (DM sending via `discord/DashSender.plugin.js`).
- Editing schedules via the API.
- Remote MCP endpoint (`/api/mcp`) if another MCP client (e.g. Claude) is added later.
- `/#add?text=...` deep links and PWA manifest icon shortcuts (open editor prefilled and wait to save).
