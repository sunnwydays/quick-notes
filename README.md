# Dash

One-tap dictation notes for Android phones and Boox e-readers. Tap a category to read its notes; hold it and let go to write one with the keyboard up, ready for Gboard voice typing.

Live: https://dash-notes.vercel.app

## Using it

**Install:** open the link in Chrome, ⋮ → **Add to Home screen**. On a Boox, use Chrome, not the built-in browser.

**Write a note:** hold a category until it turns black and let go. Enter adds the note (in a Schedule it starts a new line). **Save** or Android's back button saves and goes home; **Discard** throws it away. Drafts survive the app closing.

**Add note** (the big button in the middle) files each note by its first words:
- A folder's name or a word for it goes there and is removed: `bring blender` → `- blender` in Bring. Words, including Gboard mishearings, are in `FOLDER_WORDS` in `autofile.js`.
- A project's own name works too.
- `I think …` / `I feel …` / `today was …` → Journal, keeping the words; `thought …` → Journal, word removed (`FOLDER_CUES`).
- `now call the dentist` or `asap call the dentist` → Todo as `now: call the dentist`.
- Anything else → Todo. Schedule is never picked.

**Home screen:** categories circle **Add note**, with projects above them. The header shows a few unscheduled to-dos (hold to tick) and today's schedule (tap to open the planner). The **Workout** circle shows the gym and sprint days (edit them in `workout.js`). The header icons open **Blank** and the **Week planner**; ☰ holds **New project**, **Export**, **Help**, sync, **Hard refresh** and **Log in**. Help's text lives in `index.html`, so update it when behaviour changes.

**Search:** the box at the top shows every note containing all the typed words, grouped by category.

**Read:** tap a category to see its notes, newest first, with Delete and Replace. Task lists and projects also have a tick to mark a note done. Everything has Undo. Double-tap or hold a blank spot to go back.

**Todo:** to-dos the planner has put on a day sit under **Scheduled** at the bottom. Ones for today with no time stay in the main list, marked **Today**.

**Back burner:** goals set aside, in the lower half of the Working on screen. ↓ on a Working on note or the flame on a Todo note moves it there; ↑ moves it back. Add note files `back burner …` there.

**Projects:** ☰ → **New project**. To remove one, open it and tap **Remove project** (deletes its notes).

**Schedule:** tapping Schedule (or today's schedule on home) opens the Week planner. Schedules are still saved as notes in the Schedule category, one per day. To write one as text, hold Schedule or tap **Paste** in the planner's ☰ menu, one block per line:

```
Sun (full day)
7:15-8:45 IBM OA: 30m prep, then the real thing
11:30 lunch
17:00 dinner, 17:45 chess, 18:30 job apps
No new material after that, early night
```

- A block starts with a time or range (`9:00`, `9am`, `10:30 to 12`, or bare `10`/`830` if it follows the block above). Without am/pm, a time earlier than the last one counts as afternoon. Lines without a time are notes under the block above; a comma then a time starts another block.
- A line starting with a day (`Sun`, `Tomorrow`, `Tue 27 Oct`) starts that day's schedule, so a multi-day paste fills one day each. Without a heading it's today.
- **Paste** replaces each named day in the planner, after asking. Undo reverses it for days in the open week. Start a title with `Fixed:` to pin it at its time; meals, wake, sleep, exams and games are pinned too.
- Removed features are listed in [docs/removed-features.md](docs/removed-features.md).

### Week planner

The **calendar icon** on home opens it. Drag a Todo onto a day to commit to it, or into the timeline to give it a time. It saves itself and syncs as normal Schedule notes. Details, including how dragging and breaks work: [docs/planner.md](docs/planner.md).

**Lists** have addresses too: `/#list/Buy` opens Buy on top of home (any list name, any case). The Snip to Cal bar links to these.

**Blank** (code name Transfer): three text boxes for copying text between computers, at `/#blank/1` to `/#blank/3` (`#transfer/N` still works). They sync like notes (needs login on both sides), autosave a second after typing, and poll every 5 s (`PAD_POLL_MS`). **Previous** swaps in the last overwritten text (two kept, `PAD_KEEP`). No file support.

**On a computer:** Esc goes back, Ctrl+Enter saves, 1–8 open categories, / searches, ? opens Help with the full list.

**Back up:** **Export** downloads every note as `.txt`; **Copy all** copies the notes showing in the open list, one bullet each.

**Sync:** ☰ → **Log in** with your email and the emailed code, once per device. Optional; without it notes stay on the device. The cloud in the ☰ menu shows sync state; logged out, tapping it opens login.

**Offline:** works with no internet after the first load; changes sync later. For offline voice typing, download Gboard's offline speech pack.

## How it works

Plain HTML, CSS and JS: no framework, no build step. The JS files are plain `<script>` tags sharing one global scope, loaded in `index.html` order; top-level code can only use files above it. Add any new file to `sw.js`'s cache list too.

| File | What it does |
| --- | --- |
| `index.html` | The seven screens as `<section>`s (one shown at a time), plus Help's text. |
| `data.js` | Constants, saved data (`data`) and helpers. |
| `views.js` | Screen switching, history/back, Undo banner, reload after deploy. |
| `gestures.js` | Hold-and-release, double-tap and hold-to-go-back. |
| `home.js` | Home screen, ☰ menu, New project, Add note. |
| `editor.js` | Note editor: Enter to add, drafts, Save/Discard. |
| `autofile.js` | Picks Add note's folder. |
| `search.js` | Search. |
| `entries.js` | Notes screen. |
| `transfer.js` | Transfer pads (hidden categories `Transfer 1`–`3`). |
| `workout.js` | The gym workouts and their screen. |
| `schedule.js` | Schedule parsing and the home schedule column. |
| `plan.html`, `plan.css`, `plan.js` | Week planner, tray, templates and budgets. |
| `plan-engine.js` | Timing and restacking shared by the planner and Schedule. |
| `export.js` | Export and Copy all. |
| `sync.js` | Supabase sync. |
| `login.js` | Email-code login. |
| `help.js` | Opens Help. |
| `keys.js` | Keyboard shortcuts. |
| `main.js` | Startup, loaded last. |
| `schema.sql` | Supabase tables, RLS and triggers. |
| `style.css` | E-ink friendly: black on white, big targets, no shadows or animations. |
| `sw.js` | Service worker caching the app for offline. |
| `manifest.json`, `icons/`, `fonts/` | PWA metadata, icons, Atkinson Hyperlegible and Literata. |
| `api/` | The REST API's Vercel functions; the shared code is `api/_lib/dash.js`. |

**Data** lives in `localStorage` under `quicknotes`:

```json
{
  "categories": [
    { "name": "Todo", "updatedAt": "1970-01-01T00:00:00.000Z", "deletedAt": null, "dirty": false }
  ],
  "entries": [
    { "id": "lq3x9a2k4f", "category": "Todo", "text": "- buy milk", "createdAt": "2026-10-23T18:05:00.000Z",
      "updatedAt": "2026-10-23T18:05:00.000Z", "deletedAt": null, "dirty": false }
  ]
}
```

Deletes set `deletedAt` (a tombstone) so they can sync; `dirty` means not uploaded yet. The draft is in `quicknotes-draft`. Startup calls `navigator.storage.persist()`.

**Back button:** each screen pushes a history entry, and the editor saves in `popstate`, so Save (`history.back()`) and the hardware back button behave the same.

**Keyboard on tap:** Android only raises the keyboard when focus comes straight from a real tap, so `textarea.focus()` must run in the click/`pointerup` handler, never in a timeout or async callback.

**Enter adds the note:** caught on `keydown`, on `beforeinput` (`insertLineBreak`, since Gboard sends key code 229), and as a fallback in `input`. On save, each non-empty line becomes its own note, a millisecond apart.

**Updates:** `sw.js` serves from cache and refreshes in the background. Open pages also check for a new version when they come back to the screen and every 5 minutes (`checkForUpdates`). When there is one they reload themselves ~2 s later, only when nothing typed would be lost (`reloadForUpdate`).

**Sync:** tables `qn_entries` and `qn_categories` in the Supabase project `job-tracker` (`schema.sql`), with RLS per account, so the publishable key in `sync.js` is safe. Each sync pushes `dirty` rows, pulls newer ones and merges: deletes win for notes, the newer `updatedAt` wins for categories. Triggers enforce the same server-side. Failures stay `dirty` and retry. Re-read storage before saving after a network wait ([docs/two-tabs-sync-bug.md](docs/two-tabs-sync-bug.md)).

**Login:** Supabase emails a one-time code (`/auth/v1/otp`, `create_user: false`; the Magic Link template must include `{{ .Token }}`), verified at `/auth/v1/verify`. The session is kept in `quicknotes-auth` and refreshed automatically. Sign-ups are off. Logging in marks every local row dirty so existing notes merge in.

## REST API

Lets an assistant (Meta Muse) read and add notes, tick off and move them, and read the schedule; endpoints are in [docs/api.md](docs/api.md). The app itself doesn't use it. It runs as Vercel functions with no dependencies, reusing `autofile.js`, `schedule.js` and `plan-engine.js`.

### Setting it up

1. **Get the Supabase values:** in the `job-tracker` project, copy the secret key (Project Settings → API Keys, `sb_secret_…`) and your user UUID (Authentication → Users).
2. **Make a key for Muse:**
   ```sh
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. **Add to Vercel** (project `quick-notes` → Settings → Environment Variables):

   | Name | Value |
   | --- | --- |
   | `SUPABASE_SECRET_KEY` | the secret key |
   | `DASH_USER_ID` | your user UUID |
   | `DASH_API_KEYS` | `muse:` followed by the key from step 2 (more callers: `muse:…,other:…`) |
   | `DASH_TIMEZONE` | `America/Toronto` |

4. **Redeploy** (Deployments → latest → ⋯ → Redeploy), since variables only apply to new deploys.
5. **Tell Muse:** give it [docs/api.md](docs/api.md) and ask it to connect. Enter the key from step 2, without `muse:`, only in its secure key prompt, never in chat.
6. **Check:** ask Muse to add a test note, move it to Back burner, tick it off and read today's schedule.

Never commit either key. To revoke Muse, remove its pair from `DASH_API_KEYS` and redeploy.

Tests: `node --test tests/api.test.mjs`.

## Discord sender

`discord/DashSender.plugin.js` is a [BetterDiscord](https://betterdiscord.app) plugin that DMs the notes in the **Discord** category from your own account. A note is `- alex see you at 6`: recipient (nickname, display name or username, up to 3 words), then the message.

- Only works while Discord is open; there is no server. Queued notes send when it next opens.
- Sends notes untouched for 2 minutes, at most 10 per run, 3–6 s apart, every 60 s.
- Sent notes are listed under **Sent**. A failed one becomes `- ! alex … (reason)` and is skipped until you fix it.

**Install:** install BetterDiscord, copy the file into `%APPDATA%\BetterDiscord\plugins\`, enable it in Settings > Plugins, then log in from its settings (email, then the code, same as Dash). After editing the repo copy, copy it over again. **Aliases** (one per line, `name = username | user id | channel id`) cover names that don't match anyone. The plugin only holds the publishable key and your login session, never a service key.

## Development

Service workers need `https://` or `localhost`, so serve the folder:

```sh
npx serve .
# or
python -m http.server 8000
```

If edits don't show, hard-refresh or unregister the service worker in DevTools. Use DevTools' device emulator, and a real Android device for keyboard and Gboard behaviour.

## Deploying

The Vercel project `quick-notes` is linked to this repo. Every push to `main` deploys to production; other branches get preview URLs.

## Android app (Boox)

A Trusted Web Activity wrapping https://dash-notes.vercel.app. It holds no app code, so it only needs rebuilding if the name, icon or start URL changes.

1. **Build:** on pwabuilder.com, paste the live URL, Package for Stores → Android, signing key "New". Keep `signing.keystore` and `signing-key-info.txt`. Install the signed `.apk`, not the `.aab`.
2. **Install:** copy the `.apk` to the Boox, open it from the file manager (not Neo Reader), allow installs, and map the side button to it.
3. **URL bar:** [.well-known/assetlinks.json](.well-known/assetlinks.json) links the site to package `app.vercel.dash_notes.twa` and the signing key's SHA-256. If the bar shows, reinstall after the file is live; update the fingerprint if the key changes.
