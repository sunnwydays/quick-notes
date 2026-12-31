import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { endpoint, authorized, getCategories, getNotes, postNotes, completeNotes, restoreNotes, removeNotes, moveNote, getSchedule } = require('../api/_lib/dash.js');

const note = (id, category, text, createdAt = '2026-01-05T12:00:00.000Z') => ({ id, category, text, createdAt });

function fakeDb(notes = [], projects = ['ai-tutor']) {
  const rows = notes.map((n) => ({ ...n }));
  const live = () => rows.filter((r) => !r.how);
  return {
    rows,
    categories: async () => projects,
    entries: async (cats) => live().filter((r) => cats.includes(r.category)),
    byId: async (ids) => live().filter((r) => ids.includes(r.id)),
    insert: async (added) => rows.push(...added.map((n) => ({ ...n }))),
    doneById: async (ids) => rows.filter((r) => r.how === 'done' && ids.includes(r.id)),
    retag: async (id) => {
      const row = rows.find((r) => r.id === id && r.how === 'done');
      if (row) row.how = 'undone';
      return Boolean(row);
    },
    remove: async (id, how) => {
      const row = live().find((r) => r.id === id);
      if (row) row.how = how;
      return Boolean(row);
    },
  };
}

const post = (db, body) => postNotes({ db, body });
const get = (db, query = {}) => getNotes({ db, query });

async function call(handler, { method = 'GET', headers = {}, body } = {}) {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(s) { this.body = JSON.parse(s); } };
  await handler({ method, headers, body, query: {} }, res);
  return res;
}

test('only a listed Bearer key gets in', async () => {
  const keys = 'muse:abc123,other:def456';
  assert.ok(authorized('Bearer abc123', keys));
  assert.ok(authorized('Bearer def456', keys));
  for (const header of [undefined, '', 'Bearer', 'Bearer muse:abc123', 'Bearer abc12', 'abc123']) {
    assert.equal(authorized(header, keys), false, header);
  }
  assert.equal(authorized('Bearer x', ''), false);

  process.env.DASH_API_KEYS = keys;
  const handler = endpoint({ GET: getCategories }, () => fakeDb());
  assert.equal((await call(handler)).statusCode, 401);
  assert.equal((await call(handler, { headers: { authorization: 'Bearer nope' } })).statusCode, 401);
  const headers = { authorization: 'Bearer abc123' };
  assert.equal((await call(handler, { headers })).statusCode, 200);
  const bar = { authorization: 'Bearer bar789' };
  assert.equal((await call(handler, { headers: bar })).statusCode, 401);
  process.env.DASH_API_KEY_BAR = 'bar789';
  assert.equal((await call(handler, { headers: bar })).statusCode, 200);
  assert.equal((await call(handler, { headers })).statusCode, 200);
  delete process.env.DASH_API_KEY_BAR;
  assert.equal((await call(handler, { headers, method: 'DELETE' })).statusCode, 405);
  const posting = endpoint({ POST: postNotes }, () => fakeDb());
  assert.equal((await call(posting, { headers, method: 'POST', body: '{bad' })).statusCode, 400);
});

test('categories say what each allows', async () => {
  const { categories } = await getCategories({ db: fakeDb([], ['ai-tutor', 'Plan week', 'Todo']) });
  const by = Object.fromEntries(categories.map((c) => [c.name, c]));
  assert.equal(by['ai-tutor'].type, 'project');
  assert.equal(by['Plan week'], undefined);
  assert.deepEqual([by.Journal.readable, by.Journal.writable, by.Journal.checkable], [false, true, false]);
  assert.deepEqual([by.Discord.readable, by.Discord.writable], [false, false]);
  assert.deepEqual([by.Schedule.readable, by.Schedule.writable], [false, false]);
  assert.deepEqual(by.Todo.moveTargets, ['Back burner']);
});

test('notes are filed like Add note, never to Schedule or Discord', async () => {
  const db = fakeDb();
  const { added } = await post(db, { text: 'buy an apple.\nbring blender\ndm alex hi\nai tutor new idea\nschedule dentist' });
  assert.deepEqual(added.map((n) => [n.category, n.text]), [
    ['Buy', '- apple'], ['Bring', '- blender'], ['Todo', '- dm alex hi'], ['ai-tutor', '- new idea'], ['Todo', '- schedule dentist'],
  ]);
  assert.ok(added[0].createdAt > added[1].createdAt);
});

test('blocked categories are refused', async () => {
  for (const category of ['Discord', 'Schedule', 'Plan week', 'Transfer 1']) {
    await assert.rejects(post(fakeDb(), { text: 'x', category }), { status: 403 });
    await assert.rejects(get(fakeDb(), { category }), { status: 403 });
  }
  await assert.rejects(post(fakeDb(), { text: 'x', category: 'nope' }), { status: 400 });
});

test('exact duplicates are skipped and near ones held back unless forced', async () => {
  const db = fakeDb([note('a', 'Todo', '- call dentist')]);
  const same = await post(db, { text: 'Call dentist.', category: 'Todo' });
  assert.equal(same.skipped[0].reason, 'exact_duplicate');
  const near = await post(db, { text: 'book dentist appointment', category: 'Todo' });
  assert.equal(near.added.length, 0);
  assert.equal(near.similar[0].matches[0].id, 'a');
  assert.equal((await post(db, { text: 'call mom', category: 'Todo' })).added.length, 1);
  assert.equal((await post(db, { text: 'book dentist appointment', category: 'Todo', force: true })).added.length, 1);
  assert.equal((await post(db, { text: 'eggs\neggs', category: 'Buy' })).added.length, 1);
});

test('at most 10 lines per call', async () => {
  const text = Array.from({ length: 11 }, (_, i) => `item ${i}`).join('\n');
  await assert.rejects(post(fakeDb(), { text, category: 'Todo' }), { status: 400 });
});

test('Journal is kept whole and can only be written', async () => {
  const db = fakeDb([note('j', 'Journal', '- today was long')]);
  for (const body of [{ text: 'today was long\nand fine', category: 'Journal' }, { text: 'journal today was long\nand fine' }]) {
    const { added, similar } = await post(db, body);
    assert.deepEqual(added.map((n) => [n.category, n.text]), [['Journal', '- today was long\nand fine']]);
    assert.equal(similar.length, 0);
  }
  await assert.rejects(get(db, { category: 'Journal' }), { status: 403 });
  assert.equal((await get(db)).total, 0);
  const done = await completeNotes({ db, body: { id: 'j' } });
  assert.equal(done.completed.length, 0);
  await assert.rejects(moveNote({ db, body: { id: 'j', to: 'Back burner' } }), { status: 403 });
});

test('reading filters by category, words and limit', async () => {
  const db = fakeDb([
    note('a', 'Todo', '- call the dentist', '2026-01-02T00:00:00.000Z'),
    note('b', 'Buy', '- dentist floss', '2026-01-03T00:00:00.000Z'),
    note('c', 'Discord', '- alex dentist', '2026-01-04T00:00:00.000Z'),
  ]);
  assert.deepEqual((await get(db, { search: 'DENTIST' })).notes.map((n) => n.id), ['b', 'a']);
  const one = await get(db, { limit: '1' });
  assert.deepEqual([one.notes.length, one.total], [1, 2]);
  assert.equal((await get(db, { category: 'todo' })).notes[0].scheduled, null);
});

test('openOnly leaves out to-dos the planner has on a later day', async () => {
  const value = { days: { '2099-01-01': { blocks: [{ id: 'x', text: 'call', shelf: true, todoId: 'a' }] } } };
  const db = fakeDb([
    note('a', 'Todo', '- call'), note('b', 'Todo', '- email'),
    note('p', 'Plan week', JSON.stringify({ key: '2099-W01', value })),
  ]);
  assert.deepEqual((await get(db, { category: 'Todo', openOnly: 'true' })).notes.map((n) => n.id), ['b']);
  const all = await get(db, { category: 'Todo' });
  assert.match(all.notes.find((n) => n.id === 'a').scheduled, /Jan/);
});

test('complete ticks notes off, at most 5 at a time', async () => {
  const db = fakeDb([note('a', 'Todo', '- a'), note('b', 'ai-tutor', '- b')]);
  const out = await completeNotes({ db, body: { ids: ['a', 'b', 'gone'] } });
  assert.deepEqual(out.completed.map((n) => n.id), ['a', 'b']);
  assert.equal(out.errors[0].id, 'gone');
  assert.deepEqual(db.rows.map((r) => r.how), ['done', 'done']);
  await assert.rejects(completeNotes({ db, body: { ids: ['1', '2', '3', '4', '5', '6'] } }), { status: 400 });
  await assert.rejects(completeNotes({ db, body: { ids: [] } }), { status: 400 });
});

test('move follows the app and leaves a new copy', async () => {
  const db = fakeDb([note('a', 'Todo', '- a'), note('b', 'Buy', '- b')]);
  const out = await moveNote({ db, body: { id: 'a', to: 'back burner' } });
  assert.equal(out.note.category, 'Back burner');
  assert.equal(db.rows[0].how, 'moved');
  assert.equal(db.rows[2].text, '- a');
  await assert.rejects(moveNote({ db, body: { id: 'b', to: 'Back burner' } }), { status: 403 });
});

test('the schedule is read on Toronto days', async () => {
  // Saved 10 PM Monday in Toronto, already Tuesday in UTC.
  const db = fakeDb([
    note('s', 'Schedule', 'To do · cut nails\n9:00-10:00 Study 345 (done = one page)\nStart: open notes', '2026-01-06T03:00:00.000Z'),
  ]);
  const { timezone, days } = await getSchedule({ db, query: { date: '2026-01-05', days: '2' } });
  assert.equal(timezone, 'America/Toronto');
  assert.equal(days[0].heading, 'Mon 5 Jan 2026');
  assert.deepEqual(days[0].shelf, ['cut nails']);
  assert.deepEqual(days[0].blocks[0], {
    start: 540, end: 600, startTime: '9:00am', endTime: '10:00am',
    title: 'Study 345', first: 'open notes', done: 'one page', next: [],
  });
  assert.deepEqual(days[1].blocks, []);
  await assert.rejects(getSchedule({ db, query: { date: '2026-02-30' } }), { status: 400 });
});

test('the schedule exposes stable Stride workout booking IDs without altering ordinary blocks', async () => {
  const weekValue = {
    days: {
      '2027-01-13': {
        wake: '07:30',
        blocks: [
          { id: 'b1', text: 'Easy run 4 km', duration: 35, shelf: false, pinned: '10:00', training: { id: 'stride-r1', sport: 'Run', km: 4 } },
          { id: 'b2', text: 'Upper workout', duration: 45, shelf: true, training: { id: 'stride-u1', sport: 'Strength', km: 0 } },
        ],
      },
    },
  };
  const db = fakeDb([
    note('s1', 'Schedule', 'Wed 13 Jan 2027\nTo do · Upper workout\n9:00-9:50 Study 345\n10:00-10:35 Easy run 4 km'),
    note('p1', 'Plan week', JSON.stringify({ key: '2027-W02', value: weekValue })),
  ]);
  const { days, workouts } = await getSchedule({ db, query: { date: '2027-01-11', days: '7' } });
  const wed = days.find((d) => d.date === '2027-01-13');
  assert.equal(wed.blocks[0].workoutId, undefined);
  assert.equal(wed.blocks[1].workoutId, 'stride-r1');
  assert.deepEqual(wed.blocks[1].training, { id: 'stride-r1', sport: 'Run', km: 4 });
  assert.deepEqual(workouts, [
    { workoutId: 'stride-r1', date: '2027-01-13', start: 600, end: 635, shelf: false, title: 'Easy run 4 km', sport: 'Run', km: 4 },
    { workoutId: 'stride-u1', date: '2027-01-13', start: null, end: null, shelf: true, title: 'Upper workout', sport: 'Strength', km: 0 },
  ]);
});

test('a tick can be taken back once, as a copy', async () => {
  const db = fakeDb([note('a', 'Buy', '- creatine'), note('b', 'Buy', '- oats')]);
  await completeNotes({ db, body: { ids: ['a'] } });
  const out = await restoreNotes({ db, body: { ids: ['a', 'b'] } });
  assert.deepEqual(out.restored.map((n) => [n.text, n.createdAt]), [['- creatine', '2026-01-05T12:00:00.000Z']]);
  assert.notEqual(out.restored[0].id, 'a');
  assert.equal(out.errors[0].id, 'b');
  assert.equal(db.rows[0].how, 'undone');
  assert.equal((await restoreNotes({ db, body: { ids: ['a'] } })).restored.length, 0);
});

test('an added note can be removed, but not one the API could not add', async () => {
  const db = fakeDb([note('a', 'Buy', '- creatine'), note('s', 'Schedule', 'plan')]);
  const out = await removeNotes({ db, body: { ids: ['a', 's'] } });
  assert.deepEqual(out.removed.map((n) => n.id), ['a']);
  assert.equal(out.errors[0].id, 's');
  assert.equal(db.rows[0].how, 'undone');
});
