// The REST API's shared core (docs/api.md). The files in api/ are one line each
// and call endpoint() with a handler from here. It reads and writes the same
// Supabase rows the app syncs, and reuses the app's own filing and schedule code.

// "Today" and schedule headings mean Sunny's day, not the server's UTC one.
process.env.TZ = process.env.DASH_TIMEZONE || 'America/Toronto';

const crypto = require('node:crypto');
const { fileNote, stripLead, stripTrailingPeriods, noteKey } = require('../../autofile.js');
const { layoutDay } = require('../../plan-engine.js');
const schedule = require('../../schedule.js');

const SUPABASE_URL = 'https://zcsfiovwomnkdhnfkoqk.supabase.co';
const PAGE = 1000;
// Discord notes are sent as real DMs (discord/DashSender.plugin.js), so the API
// can't write them unless this is flipped.
const ALLOW_DISCORD_WRITE = false;
const LINE_CAP = 10;
const ID_CAP = 5;

const PLAN_WEEK = 'Plan week';
// data.js's HIDDEN_CATEGORIES: app storage, not notes.
const HIDDEN = ['Transfer 1', 'Transfer 2', 'Transfer 3', PLAN_WEEK, 'Plan template', 'Plan goals'];
const MOVES = { Todo: 'Back burner', 'Working on': 'Back burner', 'Back burner': 'Working on' };

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---------- categories ----------

function access(name) {
  const builtIn = BUILT_IN.includes(name);
  const blocked = name === SCHEDULE || HIDDEN.includes(name);
  const discord = name === 'Discord';
  const journal = name === 'Journal';
  const readable = !blocked && !discord && !journal;
  return {
    name,
    type: builtIn ? 'built-in' : 'project',
    readable,
    writable: !blocked && (!discord || ALLOW_DISCORD_WRITE),
    checkable: readable,
    moveTargets: MOVES[name] ? [MOVES[name]] : [],
  };
}

// Built-ins and live projects, without the hidden ones.
async function categoryList(db) {
  const projects = (await db.categories()).filter((n) => !BUILT_IN.includes(n) && !HIDDEN.includes(n));
  return [...BUILT_IN, ...projects].map(access);
}

// The category a request named, ignoring case.
function findCategory(list, name, status = 400) {
  if (typeof name !== 'string') throw new ApiError(400, 'category must be a string');
  const wanted = name.trim().toLowerCase();
  if (HIDDEN.some((n) => n.toLowerCase() === wanted)) throw new ApiError(403, `${name} is not available`);
  const found = list.find((c) => c.name.toLowerCase() === wanted);
  if (!found) throw new ApiError(status, `Unknown category: ${name}`);
  return found;
}

// ---------- notes ----------

const newestFirst = (a, b) => b.createdAt.localeCompare(a.createdAt);

function publicNote({ id, category, text, createdAt }) {
  return { id, category, text, createdAt };
}

// Points schedule.js's data helpers at rows already downloaded. Everything that
// reads them must run before the next await, since requests can share a server.
function useEntries(rows) {
  const entriesFor = (cat) => rows.filter((e) => e.category === cat).sort(newestFirst);
  Object.assign(globalThis, {
    PLAN_WEEK,
    layoutDay,
    entriesFor,
    plannerNotes(category) {
      const notes = new Map();
      for (const entry of entriesFor(category)) {
        try {
          const note = JSON.parse(entry.text);
          if (typeof note?.key === 'string' && !notes.has(note.key) && note.value && typeof note.value === 'object') {
            notes.set(note.key, { entry, value: note.value });
          }
        } catch {
          // A malformed version: the one before it is used.
        }
      }
      return notes;
    },
    scheduleOn: (key) => entriesFor(SCHEDULE).find((e) => schedule.scheduleDay(e) === key),
    dayLabel: (key) => schedule.keyDate(key).toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' }),
  });
}

function intParam(value, name, fallback, max) {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw new ApiError(400, `${name} must be a positive integer`);
  return Math.min(n, max);
}

async function getCategories({ db }) {
  return { categories: await categoryList(db) };
}

async function getNotes({ query, db }) {
  const list = await categoryList(db);
  const limit = intParam(query.limit, 'limit', 50, 200);
  const openOnly = query.openOnly === 'true' || query.openOnly === '1';
  let wanted = list.filter((c) => c.readable).map((c) => c.name);
  if (query.category !== undefined) {
    const found = findCategory(list, query.category);
    if (!found.readable) {
      throw new ApiError(403, found.name === SCHEDULE ? 'Read the schedule with GET /api/schedule' : `${found.name} can't be read`);
    }
    wanted = [found.name];
  }
  const extra = wanted.includes('Todo') ? [PLAN_WEEK, SCHEDULE] : [];
  const rows = await db.entries([...wanted, ...extra]);

  let when = new Map();
  let open = null;
  if (extra.length) {
    useEntries(rows);
    when = schedule.scheduledTodos();
    if (openOnly) open = new Set(schedule.openTodos(when).map((e) => e.id));
  }
  const terms = String(query.search || '').toLowerCase().split(/\s+/).filter(Boolean);
  const notes = rows
    .filter((e) => wanted.includes(e.category))
    .filter((e) => !open || e.category !== 'Todo' || open.has(e.id))
    .filter((e) => terms.every((w) => e.text.toLowerCase().includes(w)))
    .sort(newestFirst);
  return {
    notes: notes.slice(0, limit).map((e) => ({
      ...publicNote(e),
      ...(e.category === 'Todo' && { scheduled: when.get(e.id)?.label ?? null }),
    })),
    total: notes.length,
  };
}

// Words that say little about what a note is about.
const STOP_WORDS = new Set(('a an the to my me i for of and or on in at with from some more new is it this that ' +
  'get buy bring book call do make check email text send fix finish need').split(' '));

function words(text) {
  const all = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  return new Set(all.filter((w) => !STOP_WORDS.has(w)).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w)));
}

// True when most of the shorter note's words are in the other.
function similar(a, b) {
  const [x, y] = [words(a), words(b)];
  const smaller = Math.min(x.size, y.size);
  return smaller > 0 && [...x].filter((w) => y.has(w)).length / smaller > 0.5;
}

const bulleted = (line) => BULLET + line.trim().replace(/^-\s*/, '');

async function postNotes({ body, db }) {
  const { text, category, force = false } = body;
  if (typeof text !== 'string') throw new ApiError(400, 'text is required');
  if (typeof force !== 'boolean') throw new ApiError(400, 'force must be true or false');
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l && l !== '-');
  if (!lines.length) throw new ApiError(400, 'text is empty');

  const list = await categoryList(db);
  const writable = (found) => {
    if (!found.writable) throw new ApiError(403, `${found.name} can't be written`);
    return found.name;
  };
  const explicit = category === undefined || category === null ? null : writable(findCategory(list, category));
  // Schedule and a blocked Discord are never auto-filed to: "dm alex" lands in Todo.
  const fileable = list.filter((c) => c.writable).map((c) => c.name);

  // A journal entry stays whole.
  let items;
  const filedFirst = explicit ? null : fileNote(bulleted(lines[0]), fileable);
  if (explicit === 'Journal' || filedFirst?.cat === 'Journal') {
    const entry = text.trim();
    const whole = explicit ? bulleted(entry) : fileNote(bulleted(entry), fileable).text;
    items = [{ input: entry, cat: 'Journal', text: whole }];
  } else {
    if (lines.length > LINE_CAP) throw new ApiError(400, `At most ${LINE_CAP} lines per call`);
    items = lines.map((input) => {
      if (explicit) return { input, cat: explicit, text: stripLead(explicit, bulleted(input)) };
      const filed = fileNote(bulleted(input), fileable);
      return { input, cat: filed.cat, text: stripTrailingPeriods(filed.cat, filed.text) };
    });
  }

  const rows = await db.entries([...new Set(items.map((i) => i.cat).filter((c) => c !== 'Journal'))]);
  const base = Date.now();
  const added = [];
  const skipped = [];
  const near = [];
  items.forEach(({ input, cat, text: noteText }, i) => {
    if (cat !== 'Journal') {
      const existing = rows.filter((e) => e.category === cat);
      const key = noteKey(noteText);
      if ([...existing, ...added.filter((e) => e.category === cat)].some((e) => noteKey(e.text) === key)) {
        skipped.push({ input, category: cat, reason: 'exact_duplicate' });
        return;
      }
      const matches = force ? [] : existing.filter((e) => similar(e.text, noteText));
      if (matches.length) {
        near.push({ input, category: cat, matches: matches.slice(0, 5).map(({ id, text }) => ({ id, text })) });
        return;
      }
    }
    // A millisecond apart, first line newest, as the app's editor does.
    added.push({ id: newId(), category: cat, text: noteText, createdAt: new Date(base - i).toISOString() });
  });
  if (added.length) await db.insert(added);
  return { added, skipped, similar: near };
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// The live note with this id, if the API may check it off or move it (or, for
// `allowed` 'writable', if it could have added it).
async function findNotes(db, ids, allowed = 'checkable') {
  const list = await categoryList(db);
  const rows = await db.byId(ids);
  const ok = new Set(list.filter((c) => c[allowed]).map((c) => c.name));
  return (id) => {
    const note = rows.find((e) => e.id === id);
    if (!note) throw new ApiError(404, 'No live note with this id');
    if (!ok.has(note.category)) throw new ApiError(403, "Notes in this category can't be changed");
    return note;
  };
}

// The ids of a request that changes notes.
function idList(body) {
  const ids = body.ids ?? (body.id === undefined ? [] : [body.id]);
  if (!Array.isArray(ids) || !ids.length || ids.some((id) => typeof id !== 'string' || !id)) {
    throw new ApiError(400, 'Send id or ids');
  }
  if (ids.length > ID_CAP) throw new ApiError(400, `At most ${ID_CAP} ids per call`);
  return [...new Set(ids)];
}

// Runs change(id) for each, collecting the ones that couldn't be.
async function each(ids, change) {
  const done = [];
  const errors = [];
  for (const id of ids) {
    try {
      done.push(await change(id));
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      errors.push({ id, error: err.message });
    }
  }
  return { done, errors };
}

async function completeNotes({ body, db }) {
  const ids = idList(body);
  const find = await findNotes(db, ids);
  const { done, errors } = await each(ids, async (id) => {
    const note = find(id);
    if (!(await db.remove(id, 'done'))) throw new ApiError(404, 'No live note with this id');
    return publicNote(note);
  });
  return { completed: done, errors };
}

// Undo of a tick. A delete is final (schema.sql), so like the app's Undo this
// brings the note back as a copy and re-tags the old row 'undone'.
async function restoreNotes({ body, db }) {
  const ids = idList(body);
  const list = await categoryList(db);
  const ok = new Set(list.filter((c) => c.checkable).map((c) => c.name));
  const rows = await db.doneById(ids);
  const { done, errors } = await each(ids, async (id) => {
    const note = rows.find((e) => e.id === id);
    if (!note) throw new ApiError(404, 'No ticked-off note with this id');
    if (!ok.has(note.category)) throw new ApiError(403, "Notes in this category can't be changed");
    // The copy goes in first, so a failure can't lose the note.
    const copy = { ...publicNote(note), id: newId() };
    await db.insert([copy]);
    if (!(await db.retag(id))) {
      await db.remove(copy.id, 'undone');
      throw new ApiError(404, 'No ticked-off note with this id');
    }
    return copy;
  });
  return { restored: done, errors };
}

// Undo of an add.
async function removeNotes({ body, db }) {
  const ids = idList(body);
  const find = await findNotes(db, ids, 'writable');
  const { done, errors } = await each(ids, async (id) => {
    const note = find(id);
    if (!(await db.remove(id, 'undone'))) throw new ApiError(404, 'No live note with this id');
    return publicNote(note);
  });
  return { removed: done, errors };
}

// A move is a new copy plus a delete, as in the app (entries.js moveEntry). The
// copy goes in first, so a failure can't lose the note.
async function moveNote({ body, db }) {
  const { id, to } = body;
  if (typeof id !== 'string' || !id || typeof to !== 'string') throw new ApiError(400, 'Send id and to');
  const note = (await findNotes(db, [id]))(id);
  const target = MOVES[note.category];
  if (!target || target.toLowerCase() !== to.trim().toLowerCase()) {
    throw new ApiError(403, target ? `${note.category} notes can only move to ${target}` : `${note.category} notes can't be moved`);
  }
  const moved = { id: newId(), category: target, text: note.text, createdAt: new Date().toISOString() };
  await db.insert([moved]);
  if (!(await db.remove(id, 'moved'))) {
    await db.remove(moved.id, 'undone');
    throw new ApiError(404, 'No live note with this id');
  }
  return { movedFrom: { id, category: note.category }, note: moved };
}

// ---------- schedule ----------

async function getSchedule({ query, db }) {
  const { parseSchedule, blockParts, bare, clock, dayKey, keyDate, addDays, datedScheduleHeading, scheduleDay } = schedule;
  const days = intParam(query.days, 'days', 1, 7);
  const date = query.date ?? 'today';
  const now = new Date();
  let first;
  if (date === 'today' || date === 'tomorrow') {
    first = addDays(now, date === 'today' ? 0 : 1);
  } else {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || dayKey(keyDate(date)) !== date) {
      throw new ApiError(400, 'date must be today, tomorrow or YYYY-MM-DD');
    }
    first = keyDate(date);
  }
  const rows = await db.entries([SCHEDULE, PLAN_WEEK]);
  useEntries(rows);
  const planDaysByDate = new Map();
  // Walk week notes newest-first per week key (plannerNotes already keeps newest per key).
  const weekNotes = [...plannerNotes(PLAN_WEEK).values()]
    .sort((a, b) => b.entry.createdAt.localeCompare(a.entry.createdAt));
  for (const { value } of weekNotes) {
    for (const [dateKey, day] of Object.entries(value.days || {})) {
      if (!planDaysByDate.has(dateKey) && Array.isArray(day?.blocks)) {
        planDaysByDate.set(dateKey, day);
      }
    }
  }
  const entries = rows.filter((e) => e.category === SCHEDULE).sort(newestFirst).map((e) => ({ e, key: scheduleDay(e) }));
  const clean = (line) => bare(line).replace(/\u2060/g, '');
  const workouts = [];
  const daysOut = Array.from({ length: days }, (_, i) => {
    const key = dayKey(addDays(first, i));
    const entry = entries.find((x) => x.key === key)?.e;
    const plan = entry ? parseSchedule(entry.text) : { intro: [], blocks: [] };
    const planDay = planDaysByDate.get(key);
    const timedTraining = [];
    if (planDay) {
      let laid;
      try {
        laid = layoutDay(planDay).blocks;
      } catch {
        laid = [];
      }
      for (const b of laid) {
        if (!b.training?.id || b.shelf) continue;
        timedTraining.push(b);
        workouts.push({
          workoutId: b.training.id,
          date: key,
          start: b.start,
          end: b.until,
          shelf: false,
          title: clean(b.text || ''),
          sport: b.training.sport,
          km: b.training.km ?? 0,
        });
      }
      for (const b of planDay.blocks) {
        if (!b.training?.id || !b.shelf) continue;
        workouts.push({
          workoutId: b.training.id,
          date: key,
          start: null,
          end: null,
          shelf: true,
          title: clean(b.text || ''),
          sport: b.training.sport,
          km: b.training.km ?? 0,
        });
      }
    }
    return {
      date: key,
      heading: datedScheduleHeading(key),
      // Untimed items. The planner writes them as "To do · name".
      shelf: plan.intro.map((line) => clean(line).replace(/^To do · /, '')),
      blocks: plan.blocks.map((b) => {
        const { title, done, first: start, next } = blockParts(b.lines);
        const cleanTitle = clean(title);
        const match = timedTraining.find((t) => t.start === b.start && t.until === b.until)
          || timedTraining.find((t) => t.start === b.start && clean(t.text || '').toLowerCase() === cleanTitle.toLowerCase());
        const out = {
          start: b.start,
          end: b.until,
          startTime: clock(b.start),
          endTime: clock(b.until),
          title: cleanTitle,
          first: clean(start),
          done: clean(done),
          next: next.map(clean),
        };
        if (match) {
          out.workoutId = match.training.id;
          out.training = {
            id: match.training.id,
            sport: match.training.sport,
            km: match.training.km ?? 0,
          };
        }
        return out;
      }),
    };
  });
  return {
    timezone: process.env.TZ,
    days: daysOut,
    workouts,
  };
}

// ---------- Supabase ----------

// The secret key skips row-level security, so every query and write here names
// the user.
function supabase(env = process.env) {
  const { SUPABASE_SECRET_KEY: key, DASH_USER_ID: user } = env;
  if (!key || !user) throw new Error('SUPABASE_SECRET_KEY and DASH_USER_ID must be set');
  const mine = `user_id=eq.${encodeURIComponent(user)}&deleted_at=is.null`;
  // A value inside in.(…): quoted, so names with commas or brackets stay whole.
  const inList = (values) =>
    encodeURIComponent(`(${values.map((v) => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',')})`);

  async function rest(method, path, body) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      method,
      headers: { apikey: key, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Supabase ${method} ${res.status}: ${await res.text()}`);
    return res.json();
  }

  async function all(path) {
    const rows = [];
    for (let offset = 0; ; offset += PAGE) {
      const page = await rest('GET', `${path}&limit=${PAGE}&offset=${offset}`);
      rows.push(...page);
      if (page.length < PAGE) return rows;
    }
  }

  const fromRow = (r) => ({ id: r.id, category: r.category, text: r.text, createdAt: new Date(r.created_at).toISOString() });
  const select = 'qn_entries?select=id,category,text,created_at';

  return {
    async categories() {
      return (await all(`qn_categories?select=name&${mine}&order=name`)).map((r) => r.name);
    },
    async entries(categories) {
      if (!categories.length) return [];
      return (await all(`${select}&${mine}&category=in.${inList(categories)}&order=created_at.desc,id`)).map(fromRow);
    },
    async byId(ids) {
      return (await all(`${select}&${mine}&id=in.${inList(ids)}&order=id`)).map(fromRow);
    },
    async doneById(ids) {
      return (await all(`${select}&user_id=eq.${encodeURIComponent(user)}&deleted_how=eq.done&id=in.${inList(ids)}&order=id`))
        .map(fromRow);
    },
    async insert(notes) {
      await rest('POST', 'qn_entries', notes.map((n) => ({
        id: n.id, user_id: user, category: n.category, text: n.text,
        created_at: n.createdAt, updated_at: n.createdAt, deleted_at: null, deleted_how: null,
      })));
    },
    // True if a ticked-off note is now tagged 'undone'.
    async retag(id) {
      const filter = `id=eq.${encodeURIComponent(id)}&user_id=eq.${encodeURIComponent(user)}&deleted_how=eq.done`;
      const rows = await rest('PATCH', `qn_entries?${filter}`, {
        deleted_how: 'undone', updated_at: new Date().toISOString(),
      });
      return rows.length > 0;
    },
    // True if a live note was deleted.
    async remove(id, how) {
      const now = new Date().toISOString();
      const rows = await rest('PATCH', `qn_entries?id=eq.${encodeURIComponent(id)}&${mine}`, {
        deleted_at: now, updated_at: now, deleted_how: how,
      });
      return rows.length > 0;
    },
  };
}

// ---------- requests ----------

// DASH_API_KEYS is "name:token,name:token", one per caller. Missing means no one.
// The snip-to-cal bar's key has its own variable, since Vercel won't show the old value to add to.
const allKeys = () => [process.env.DASH_API_KEYS, process.env.DASH_API_KEY_BAR].filter(Boolean).join(',');

function authorized(header, keys = allKeys()) {
  const [, given] = /^Bearer\s+(\S+)\s*$/i.exec(header || '') || [];
  if (!given) return false;
  const hash = (s) => crypto.createHash('sha256').update(s).digest();
  const givenHash = hash(given);
  return keys.split(',').some((pair) => {
    const token = pair.slice(pair.indexOf(':') + 1).trim();
    return token !== '' && crypto.timingSafeEqual(hash(token), givenHash);
  });
}

// A Vercel function answering the given methods, e.g. {GET: getNotes}.
function endpoint(methods, makeDb = supabase) {
  return async (req, res) => {
    const send = (status, json) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(json));
    };
    try {
      if (!authorized(req.headers.authorization)) return send(401, { error: 'Missing or wrong API key' });
      const handler = methods[req.method];
      if (!handler) {
        res.setHeader('Allow', Object.keys(methods).join(', '));
        return send(405, { error: 'Method not allowed' });
      }
      let body = {};
      if (req.method === 'POST') {
        // Vercel parses the body when it's read, and throws if it isn't JSON.
        try {
          body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
        } catch {
          body = null;
        }
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, 'Send a JSON object');
      }
      send(200, await handler({ query: req.query || {}, body, db: makeDb() }));
    } catch (err) {
      if (err instanceof ApiError) return send(err.status, { error: err.message });
      console.error(err.message);
      send(500, { error: 'Server error' });
    }
  };
}

module.exports = { endpoint, authorized, supabase, getCategories, getNotes, postNotes, completeNotes, restoreNotes, removeNotes, moveNote, getSchedule };
