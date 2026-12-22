// ---------- auto-filing ----------
// Add note on the home screen doesn't ask for a category: each note goes to the
// folder its first words name ("bring blender" goes to Bring as "blender"), or to Todo.

const DEFAULT_FOLDER = 'Todo';

// The API (api/_lib/dash.js) loads this file without data.js, so fill in the
// constants it needs. In the browser they're already defined.
if (typeof BUILT_IN === 'undefined') {
  Object.assign(globalThis, {
    BACK_BURNER: 'Back burner',
    BUILT_IN: ['Todo', 'Schedule', 'Journal', 'Working on', 'Discord', 'Buy', 'Bring', 'Back burner'],
    SCHEDULE: 'Schedule',
    BULLET: '- ',
  });
}

// Words that name a folder, including ways Gboard hears them. They're taken off
// the note. Entries for a folder that doesn't exist (a removed project) are skipped.
// A project's own name works without listing it ("ai tutor" for ai-tutor), so
// projects are only here for mishearings.
const FOLDER_WORDS = {
  Todo: ['todo', 'todos', 'to do', 'to dos', 'two do', 'too do', 'task'],
  Buy: ['buy', 'bye', 'by', 'but', 'buy a', 'bye a', 'by a', 'but a', 'buy an', 'bye an', 'by an', 'but an', 'shopping', 'shop'],
  Bring: ['bring', 'brain', 'ring', 'bring a', 'brain a', 'ring a', 'bring an', 'brain an', 'ring an', 'bring home', 'bring from home', 'pack'],
  Journal: ['journal', 'journal entry', 'diary', 'dear diary', 'thought', 'thoughts', 'thot'],
  'Working on': ['working on'],
  [BACK_BURNER]: ['back burner', 'backburner', 'back burn', 'back burners', 'back burning', 'bag burner', 'burner', 'back runner', 'backburn', 'background'],
  Discord: ['discord', 'this cord', 'dis cord', 'discord message', 'dm'],
  'watch later': ['watch', 'watch later', 'to watch'],
  'ai-tutor': ['yeah tutor'],
};

// Ways a note starts that point to a folder. Unlike folder words, they stay in the note.
const FOLDER_CUES = {
  Journal: ['today was', 'yesterday was', 'tonight was', 'i think', 'i feel', 'i wonder', 'i realized', 'i realised', 'i guess'],
};

// Matches the phrase at the start of a note as whole words, ignoring case, with
// a hyphen or any spacing between words ("to-do", "ai tutor"), plus any
// punctuation after it ("Bring: blender").
function phrasePattern(phrase) {
  const words = phrase.split(/[\s_-]+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`^${words.join('[\\s_-]+')}(?![\\p{L}\\p{N}])[\\s,.:;!?-]*`, 'iu');
}

function folderRules(allNames) {
  const names = allNames.filter((c) => c !== SCHEDULE);
  const rules = [];
  const add = (cat, phrase, keep) => {
    if (names.includes(cat)) rules.push({ cat, phrase, keep });
  };
  for (const [cat, words] of Object.entries(FOLDER_WORDS)) for (const w of words) add(cat, w, false);
  for (const [cat, words] of Object.entries(FOLDER_CUES)) for (const w of words) add(cat, w, true);
  for (const name of names) if (!BUILT_IN.includes(name)) add(name, name, false);
  // Longest first, so "bring from home" wins over "bring" and "watch later" over "watch".
  return rules.sort((a, b) => b.phrase.length - a.phrase.length);
}

// Folder words that also match with one typo in the first word ("brng", "bringg").
// Only long, distinctive words, with real words that sit one letter away left out.
const TYPO_WORDS = { Bring: 'bring', Journal: 'journal', Buy: 'shopping', Discord: 'discord' };
const NOT_TYPOS = ['being', 'though', 'through', 'brine', 'bling', 'bringing', 'discard'];

// True when a and b differ by one insertion, deletion, substitution or swap.
function oneTypoApart(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  if (x.length === y.length) return x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
  return (x.length > y.length ? x.slice(1) : x) === (y.length > x.length ? y.slice(1) : y);
}

// The folder for one line of the text box, and the note to save there. A folder
// word on its own ("- bring") isn't taken off, since that would leave nothing.
function fileNote(line, names = categoryNames()) {
  const [, bullet, text] = line.match(/^(-\s*)?(.*)$/s);
  const prefix = bullet ? BULLET : '';
  const urgent = text.match(/^(?:now|asap)(?![\p{L}\p{N}])[\s,.:;!?-]+(\S.*)$/isu);
  if (urgent) return { cat: DEFAULT_FOLDER, text: `${prefix}now: ${urgent[1]}` };
  for (const { cat, phrase, keep } of folderRules(names)) {
    const match = text.match(phrasePattern(phrase));
    if (!match) continue;
    if (keep) return { cat, text: prefix + text };
    const rest = text.slice(match[0].length);
    if (rest) return { cat, text: prefix + rest };
  }
  const [, first, rest] = text.match(/^([\p{L}]+)[\s,.:;!?-]*(.*)$/su) || [];
  const word = first && first.toLowerCase();
  if (rest && !NOT_TYPOS.includes(word) && word.length >= 4) {
    for (const [cat, target] of Object.entries(TYPO_WORDS)) {
      if (names.includes(cat) && oneTypoApart(word, target)) return { cat, text: prefix + rest };
    }
  }
  return { cat: DEFAULT_FOLDER, text: prefix + text };
}

// In the Buy and Bring folders, a note that starts "buy a"/"buy an" (or "bring a"/
// "bring an") loses those words ("buy an apple" is saved as "apple"). Nothing is
// stripped if that leaves nothing.
const LEAD_VERBS = { Buy: 'buy', Bring: 'bring' };
function stripLead(cat, text) {
  const [, bullet, body] = text.match(/^(-\s*)?(.*)$/s);
  // Added straight into Discord, a leading "discord" is the folder word said out of habit.
  if (cat === 'Discord') {
    const match = body.match(phrasePattern('discord'));
    return match && body.length > match[0].length ? (bullet ? BULLET : '') + body.slice(match[0].length) : text;
  }
  const verb = LEAD_VERBS[cat];
  if (!verb) return text;
  for (const phrase of [`${verb} an`, `${verb} a`]) {
    const match = body.match(phrasePattern(phrase));
    if (match && body.length > match[0].length) return (bullet ? BULLET : '') + body.slice(match[0].length);
  }
  return text;
}

// For notes added from the home screen that land in Buy or Bring, trailing periods come off ("milk." is saved as "milk").
function stripTrailingPeriods(cat, text) {
  if (!LEAD_VERBS[cat]) return text;
  const stripped = text.replace(/[\s.]+$/, '');
  return /[\p{L}\p{N}]/u.test(stripped) ? stripped : text;
}

// Shown above the text box while adding: the latest notes in any folder, so
// each one can be seen landing in its folder.
function latestNotes() {
  return data.entries
    .filter((e) => !e.deletedAt && e.category !== SCHEDULE && !HIDDEN_CATEGORIES.includes(e.category))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// A note already in its category isn't added again. Notes count as the same
// ignoring case, spacing, the bullet and a full stop at the end (Gboard sometimes
// adds one). Schedules are compared by changesSchedule instead.
function noteKey(text) {
  return text.replace(/^-\s*/, '').replace(/[\s.!?,]+$/, '').replace(/\s+/g, ' ').toLowerCase();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { fileNote, stripLead, stripTrailingPeriods, noteKey };
}
