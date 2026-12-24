# Dash API

REST endpoints for Sunny's notes, to-dos and schedule.

- **Base URL:** `https://dash-notes.vercel.app` (call it exactly; no redirects)
- **Auth:** `Authorization: Bearer <key>` on every request
- **Format:** JSON. `POST` bodies need `Content-Type: application/json`.
- **First check:** `GET /api/notes?limit=1`

## Errors

`{ "error": "..." }` with `400` (bad input), `401` (key), `403` (not allowed for that category), `404` (no live note with that id), `405` (method) or `500`.

## GET /api/categories

Built-in categories and Sunny's projects, with what each allows.

```json
{ "categories": [
  { "name": "Todo", "type": "built-in", "readable": true, "writable": true, "checkable": true, "moveTargets": ["Back burner"] },
  { "name": "Journal", "type": "built-in", "readable": false, "writable": true, "checkable": false, "moveTargets": [] }
] }
```

`Journal` is write-only. `Discord` is off. Read `Schedule` with `GET /api/schedule`; it can't be written.

## GET /api/notes

Live notes, newest first. All parameters are optional.

| Parameter | Meaning |
| --- | --- |
| `category` | One category or project, any case |
| `search` | Only notes containing every word |
| `limit` | Default 50, max 200 |
| `openOnly=true` | Of `Todo`, only those with no day yet, or on today with no time |

`GET /api/notes?category=Todo&openOnly=true&limit=3`

```json
{ "notes": [
  { "id": "lq3x9a2k4f", "category": "Todo", "text": "- call dentist", "createdAt": "2026-12-22T17:05:00.000Z", "scheduled": null }
], "total": 1 }
```

`total` counts matches before `limit`. `scheduled` (to-dos only) is the day or time the planner has it on, such as `"Tomorrow · 3:00p"`.

## POST /api/notes

```json
{ "text": "oat milk\neggs", "category": "Buy", "force": false }
```

- Before adding to a list, read it (`GET /api/notes?category=Buy`) so you also catch duplicates worded differently.
- Pick the `category` from what Sunny means, and send just the item: "I need to buy oat milk" is `{"text": "oat milk", "category": "Buy"}`.
- One note per line, at most 10 lines per call.
- Without `category`, the first words pick it (`bring blender` goes to Bring as `blender`, a project's name goes to that project), else `Todo`.
- `Journal` saves all of `text` as one entry.
- An identical note is left out and listed in `skipped`, so retrying is safe (except `Journal`).
- A close match is left out and listed in `similar`. If it really is new, send that line again with `"force": true`.

```json
{
  "added": [{ "id": "...", "category": "Buy", "text": "- eggs", "createdAt": "..." }],
  "skipped": [{ "input": "oat milk", "category": "Buy", "reason": "exact_duplicate" }],
  "similar": [{ "input": "...", "category": "Buy", "matches": [{ "id": "...", "text": "- ..." }] }]
}
```

## POST /api/notes/complete

Ticks notes off. At most 5 ids per call.

```json
{ "ids": ["lq3x9a2k4f"] }
```

```json
{ "completed": [{ "id": "lq3x9a2k4f", "category": "Todo", "text": "- call dentist", "createdAt": "..." }], "errors": [] }
```

Check `errors` (`[{ "id": "...", "error": "..." }]`) even on `200`.

## POST /api/notes/restore

Takes back a tick. Same body and limit as `complete`. Each note returns as a copy with a new id, since a delete is final.

```json
{ "restored": [{ "id": "...", "category": "Buy", "text": "- eggs", "createdAt": "..." }], "errors": [] }
```

## POST /api/notes/remove

Takes back an add. Same body and limit as `complete`. Answers `{ "removed": [...], "errors": [] }`.

## POST /api/notes/move

Allowed: `Todo` → `Back burner`, `Working on` → `Back burner`, `Back burner` → `Working on`. The note gets a new id.

```json
{ "id": "lq3x9a2k4f", "to": "Back burner" }
```

```json
{ "movedFrom": { "id": "lq3x9a2k4f", "category": "Todo" }, "note": { "id": "...", "category": "Back burner", "text": "- ...", "createdAt": "..." } }
```

## GET /api/schedule

| Parameter | Meaning |
| --- | --- |
| `date` | `today` (default), `tomorrow` or `YYYY-MM-DD`, in Toronto time |
| `days` | 1 to 7, default 1 |

```json
{ "timezone": "America/Toronto", "days": [
  { "date": "2026-12-22", "heading": "Tue 22 Dec 2026", "shelf": ["cut nails"], "blocks": [
    { "start": 540, "end": 600, "startTime": "9:00am", "endTime": "10:00am", "title": "Study 345", "first": "", "done": "", "next": [] }
  ] }
] }
```

`start` and `end` are minutes after midnight. `shelf` is the day's untimed items. `first` is the first action, `done` what counts as finished, `next` what to set up for the following block.
