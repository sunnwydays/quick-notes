// Constants, the saved data and helpers for reading it. Loaded first: every
// other file shares these globals (the files are plain scripts, not modules).

const STORE_KEY = 'quicknotes';
const DRAFT_KEY = 'quicknotes-draft';
const BACKUP_KEY = 'quicknotes-backup-v1';
// Opens its own screen instead of the notes list (schedule.js).
const SCHEDULE = 'Schedule';
// The editor opened by Add note on the home screen. Not a category: each note
// goes to the folder its first words name (autofile.js).
const AUTO = 'Add note';
// In button order: clockwise round the flower from the top.
const FLOWER = ['Todo', SCHEDULE, 'Journal', 'Working on', 'Discord', 'Buy', 'Bring'];
// Goals set aside for later. No button of its own: it's the lower half of the
// Working on screen, and notes move between the two with one tap (entries.js).
const BACK_BURNER = 'Back burner';
const BUILT_IN = [...FLOWER, BACK_BURNER];
// The Transfer screen's pads (transfer.js). Each is kept as a note in a category
// of this name that never gets a category row, so no pad shows up as a project,
// in search or in Export.
const TRANSFER = 'Transfer'; // stored name; the screen is shown as TRANSFER_LABEL
const TRANSFER_LABEL = 'Blank';
const PADS = [1, 2, 3].map((n) => `${TRANSFER} ${n}`);
// The gym workouts screen (workout.js). Not a category: it has no notes.
const WORKOUT = 'Workout';
const PLAN_WEEK = 'Plan week';
const PLAN_TEMPLATE = 'Plan template';
const PLAN_GOALS = 'Plan goals';
const HIDDEN_CATEGORIES = [...PADS, PLAN_WEEK, PLAN_TEMPLATE, PLAN_GOALS];
// Line icons (SVG path data, 24x24), drawn in the text colour so they stay crisp
// on e-ink and turn white on a black button. Display only; the stored (and
// synced) category name stays plain text. Projects all share the folder.
const ICONS = {
  Todo: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM8 12l3 3 5-6',
  'Working on': 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z',
  Discord: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  Buy: 'M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0',
  Bring: 'M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
  [BACK_BURNER]: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 0 2 1 3 2 3 0-3-1-5 1-8z',
  Journal: 'M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z',
  [SCHEDULE]: 'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  [AUTO]: 'M22 12h-6l-2 3h-4l-2-3H2M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
  [WORKOUT]: 'M6 6v12M18 6v12M3 9v6M21 9v6M6 12h12',
  [TRANSFER]: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
};
const PROJECT_ICON = 'M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z';
// Built-in categories that were renamed: old name -> new name.
const RENAMED = {
  'Random thought': 'Journal',
  Thought: 'Journal',
  'Bring from home': 'Bring',
};
// Built-in categories that were dropped. Their category row is removed so they
// don't turn into projects on devices that still have one.
const REMOVED = ['Random projs', 'Random projects'];
const BULLET = '- ';
const EPOCH = '1970-01-01T00:00:00.000Z';

const $ = (id) => document.getElementById(id);
// ---------- storage ----------
// Categories are {name, updatedAt, deletedAt, dirty} and entries are
// {id, category, text, createdAt, updatedAt, deletedAt, deletedHow, dirty}.
// Deleting sets deletedAt instead of removing the row, so the delete can sync
// to other devices. deletedHow says what removed it ('deleted', 'done',
// 'replaced', 'sent', 'moved', 'undone' or 'project_removed'; missing on older
// notes). A moved note is a new copy in the other category. dirty = changed here
// and not yet uploaded.

function readJSON(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function load() {
  let saved = readJSON(STORE_KEY);
  if (!saved || !Array.isArray(saved.categories) || !Array.isArray(saved.entries)) {
    saved = { categories: [], entries: [] };
  }
  // Skip and Ran over marks were removed (docs/removed-features.md).
  delete saved.marks;
  return migrate(saved);
}

// Older versions stored categories as plain names and had no sync fields.
// Anything missing counts as live and not yet uploaded.
function migrate(d) {
  if (d.categories.some((c) => typeof c === 'string') && !localStorage.getItem(BACKUP_KEY)) {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(d));
  }
  const now = new Date().toISOString();
  d.categories = d.categories.map((c) =>
    typeof c === 'string'
      ? { name: c, updatedAt: BUILT_IN.includes(c) ? EPOCH : now, deletedAt: null, dirty: true }
      : c
  );
  for (const e of d.entries) {
    if (!e.updatedAt) Object.assign(e, { updatedAt: e.createdAt, deletedAt: null, dirty: true });
  }
  for (const name of BUILT_IN) {
    if (!d.categories.some((c) => c.name === name)) {
      d.categories.push({ name, updatedAt: EPOCH, deletedAt: null, dirty: true });
    }
  }
  applyRenames(d);
  return d;
}

// Move notes under a renamed category's new name and remove the old category,
// and remove dropped categories.
// Also runs after each download, in case a device on an older version still
// saves notes under the old name.
function applyRenames(d) {
  let changed = false;
  for (const e of d.entries) {
    if (RENAMED[e.category]) {
      touch(e, { category: RENAMED[e.category] });
      changed = true;
    }
  }
  for (const c of d.categories) {
    if ((RENAMED[c.name] || REMOVED.includes(c.name)) && !c.deletedAt) {
      touch(c, { deletedAt: new Date().toISOString() });
      changed = true;
    }
  }
  return changed;
}

let data = load();

function persist() {
  prunePlannerVersions();
  localStorage.setItem(STORE_KEY, JSON.stringify(data));
}

// Each planner save adds a full new version and only the newest per key is
// read, so delete the older ones and drop their text to keep storage small.
function prunePlannerVersions() {
  const now = new Date().toISOString();
  for (const category of [PLAN_WEEK, PLAN_TEMPLATE, PLAN_GOALS]) {
    const keep = new Set([...plannerNotes(category).values()].map((note) => note.entry.id));
    for (const e of data.entries) {
      if (e.category !== category || keep.has(e.id)) continue;
      if (!e.deletedAt) touch(e, { deletedAt: now, deletedHow: 'replaced', text: '' });
      else if (e.text) touch(e, { text: '' });
    }
  }
}

// Every open tab or window of the app shares this storage but keeps its own
// copy in memory. Re-read it before saving after a network wait, so one copy
// never saves its stale data over rows another copy just downloaded.
function reload() {
  data = load();
}

window.addEventListener('storage', (e) => {
  if (e.key !== STORE_KEY) return;
  reload();
  refreshView();
});

// Record a local change so the next sync uploads it.
function touch(item, fields) {
  Object.assign(item, fields, { updatedAt: new Date().toISOString(), dirty: true });
}

function categoryIcon(cat, size = 28) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.innerHTML =
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
    `<path d="${ICONS[cat] || PROJECT_ICON}"/></svg>`;
  return span;
}

// Fill a title or heading with the category's icon and name (or other text).
function setLabel(el, cat, text = cat) {
  el.replaceChildren(categoryIcon(cat), text);
}

function categoryNames() {
  return data.categories.filter((c) => !c.deletedAt && !HIDDEN_CATEGORIES.includes(c.name)).map((c) => c.name);
}

// Projects first (each is its own button), then the built-in categories in BUILT_IN order.
function orderedCategories() {
  const names = categoryNames();
  return [
    ...names.filter((c) => !BUILT_IN.includes(c)),
    ...BUILT_IN.filter((c) => names.includes(c)),
  ];
}

function entriesFor(cat) {
  return data.entries
    .filter((e) => e.category === cat && !e.deletedAt)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function plannerNotes(category) {
  const notes = new Map();
  const versions = entriesFor(category).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
  for (const entry of versions) {
    try {
      const note = JSON.parse(entry.text);
      if (typeof note?.key === 'string' && !notes.has(note.key) && note.value && typeof note.value === 'object') {
        notes.set(note.key, { entry, value: note.value });
      }
    } catch {
      // Ignore a malformed version and look for the previous saved note.
    }
  }
  return notes;
}

function plannerNote(category, key) {
  return plannerNotes(category).get(key) ?? null;
}

function plannerEntry(category, text, previous) {
  const createdAt = new Date(Math.max(Date.now(), previous ? Date.parse(previous.createdAt) + 1 : 0)).toISOString();
  return { id: newId(), category, text, createdAt, updatedAt: createdAt, deletedAt: null, dirty: true };
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Drop empty "- " lines and surrounding whitespace.
function cleanText(text) {
  return text.split('\n').filter((line) => line.trim() !== '-').join('\n').trim();
}

// ---------- updates ----------
// Look for a new version when the app comes back to the screen and every 5 minutes
// while it's open. sw.js does the checking and tells the page if anything changed.
let lastUpdateCheck = Date.now(); // loading the page checks too

function checkForUpdates() {
  if (document.hidden || Date.now() - lastUpdateCheck < 60000) return;
  lastUpdateCheck = Date.now();
  navigator.serviceWorker.ready.then((reg) => {
    reg.update().catch(() => {});
    reg.active.postMessage('check');
  });
}

if (globalThis.navigator?.serviceWorker && globalThis.document) {
  document.addEventListener('visibilitychange', checkForUpdates);
  setInterval(checkForUpdates, 5 * 60000);
}
