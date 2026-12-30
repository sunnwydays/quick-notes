import assert from 'node:assert/strict';
import test from 'node:test';
import { trainingSessions, addTraining, reorderTimelineDrop, snapTimelineDrop, timelineDropPlace, arrangeTimelineDrop, resizeWindow, fitResize, resizeDayBlock, fitTimelineDrop, fullOpening, foldTail, applyWake, dayLoad, placeInDay, lockShownTimes, layoutDay, toggleBlockPin, dropStaleFixed, parseQuickAdd, splitLength, fitTemplateAnchors, blockKind, stickyGoalColours, workoutName, dayWorkouts, weekTraining } from '../plan-engine.js';

const block = (id, size, fields = {}) => ({ id, size, tier: 'medium', ...fields });
const times = ({ blocks }) => blocks.map(({ id, start, until }) => [id, start, until]);

test('starts at wake with the template offset, omits shelf items and includes gaps', () => {
  const day = {
    wake: '07:30', startOffset: 5,
    blocks: [block('shelf', 30, { shelf: true }), block('one', 30), block('two', 120), block('three', 45)],
  };
  const before = structuredClone(day);
  assert.deepEqual(times(layoutDay(day)), [['one', 455, 485], ['two', 490, 610], ['three', 620, 665]]);
  assert.deepEqual(day, before);
});

test('keeps fixed anchors, even if their reservation comes later in the stack', () => {
  const day = { blocks: [block('work', 45), block('meal', 30, { pinned: '07:30', tier: 'fixed' }), block('next', 30)] };
  assert.deepEqual(times(layoutDay(day)), [['meal', 450, 480], ['work', 485, 530], ['next', 540, 570]]);
});

test('allows contiguous fixed anchors through midnight', () => {
  const day = {
    wake: '21:00',
    blocks: [
      block('work', 60), block('wind-down', 60, { pinned: '22:00', tier: 'fixed' }),
      block('sleep', 60, { pinned: '23:00', tier: 'fixed' }),
    ],
  };
  assert.deepEqual(times(layoutDay(day)), [['work', 1260, 1320], ['wind-down', 1320, 1380], ['sleep', 1380, 1440]]);
  assert.deepEqual(layoutDay(day).bumped, []);
});

test('keeps pinned and flexible blocks after 22:00 when they fit by midnight', () => {
  const day = {
    blocks: [block('late pin', 45, { pinned: '22:15' }), block('late flexible', 50)],
  };
  const result = layoutDay(day);
  assert.deepEqual(times(result), [['late pin', 1335, 1380], ['late flexible', 1390, 1440]]);
  assert.deepEqual(result.bumped, []);
});

test('bumps lower priority work first and only fixed pins survive a later wake unchanged', () => {
  const day = {
    wake: '22:20',
    blocks: [
      block('old-pin', 30, { pinned: '19:00', tier: 'must' }),
      block('meal', 30, { pinned: '19:00', tier: 'fixed' }),
      block('low', 45, { tier: 'low' }), block('must', 60, { tier: 'must' }),
    ],
  };
  const result = layoutDay(day);
  assert.deepEqual(result.bumped.map((b) => b.id), ['old-pin', 'low']);
  assert.deepEqual(times(result), [['meal', 1140, 1170], ['must', 1340, 1400]]);
});

test('preserves an imported Schedule until the planner changes the day', () => {
  const day = { imported: true, blocks: [block('early', 45, { importedStart: 360, duration: 25 })] };
  assert.deepEqual(times(layoutDay(day)), [['early', 360, 385]]);
});

test('pinning a block in an imported Schedule preserves the times of nonoverlapping blocks', () => {
  const task = block('task', 45, { importedStart: 1245 });
  const review = block('review', 15, { importedStart: 1290 });
  const windDown = block('wind down', 60, { importedStart: 1320 });
  const day = { imported: true, wake: '20:45', blocks: [task, review, windDown] };
  const pinned = { ...windDown, pinned: '22:00' };
  const updated = placeInDay(day, [task, review, pinned], pinned);
  const layout = layoutDay(updated);
  assert.deepEqual(times(layout), times(layoutDay(day)));
  assert.deepEqual(layout.blocks.map((item) => item.pinned ?? null), [null, null, '22:00']);
  assert.deepEqual(layout.bumped, []);
});

test('unpinning a fixed template block lets it move like any other block', () => {
  const day = { blocks: [block('wash', 24, { pinned: '07:00', tier: 'fixed', templateAnchor: true })] };
  const unpinned = toggleBlockPin(day, 'wash', null);
  assert.equal(unpinned.blocks[0].tier, 'medium');
  assert.equal(dropStaleFixed({ id: 'old', tier: 'fixed', pinned: null }).tier, 'medium');
  assert.equal(dropStaleFixed({ id: 'kept', tier: 'fixed', pinned: '07:00' }).tier, 'fixed');
});

test('pin toggles preserve the displayed stack until an intentional reschedule', () => {
  const day = {
    blocks: [block('early', 45), block('middle', 30, { pinned: '09:00' }), block('late', 30)],
  };
  const original = times(layoutDay(day));
  const unpinned = toggleBlockPin(day, 'middle', null);
  assert.deepEqual(times(layoutDay(unpinned)), original);
  assert.equal(layoutDay(unpinned).blocks[1].pinned, null);
  const repinned = toggleBlockPin(unpinned, 'middle', '09:00');
  assert.deepEqual(times(layoutDay(repinned)), original);
  assert.equal(layoutDay(repinned).blocks[1].pinned, '09:00');
  assert.equal(toggleBlockPin(unpinned, 'middle', '09:15'), null);
});

test('an old saved tail folds into the block length', () => {
  assert.deepEqual(foldTail(block('cardio', 60, { tail: 30 })), block('cardio', 90));
  assert.deepEqual(foldTail(block('cardio', 60, { duration: 45, tail: 15 })), { ...block('cardio', 60), duration: 60 });
  assert.deepEqual(foldTail(block('plain', 30, { tail: 0 })), block('plain', 30));
});

test('load excludes fixed time, exercise, and mandatory gaps', () => {
  const day = { wake: '19:00' };
  const blocks = [
    { ...block('work', 45), start: 1140, until: 1185 },
    { ...block('meal', 30, { tier: 'fixed' }), start: 1195, until: 1225 },
    { ...block('cardio', 60, { kind: 'exercise' }), start: 1235, until: 1295 },
  ];
  assert.deepEqual(dayLoad(day, blocks), { usable: 80, placed: 45, ratio: 45 / 80 });
});

test('buffers keep the same load as open time', () => {
  const day = { wake: '20:00' };
  const work = { ...block('work', 45), start: 1200, until: 1245 };
  const buffers = [
    { ...block('slack', 20, { kind: 'buffer' }), start: 1260, until: 1280 },
    { ...block('legacy', 30, { text: 'Buffer', tier: 'fixed' }), start: 1290, until: 1320 },
  ];
  assert.deepEqual(dayLoad(day, [work, ...buffers]), { usable: 120, placed: 45, ratio: 45 / 120 });
});

test('a late wake keeps fixed commitments through screens-off and bumps flexible work', () => {
  const day = { imported: true, blocks: [
    block('fixed meeting', 30, { importedStart: 1140, tier: 'fixed' }),
    block('must', 45, { importedStart: 1170, tier: 'must' }),
    block('low', 60, { importedStart: 1225, tier: 'low' }),
    block('screens off', 60, { importedStart: 1320, tier: 'fixed', pinned: '22:00' }),
  ] };
  const result = layoutDay(applyWake(day, '20:45'));
  assert.deepEqual(times(result), [['fixed meeting', 1140, 1170], ['must', 1245, 1290], ['screens off', 1320, 1380]]);
  assert.deepEqual(result.bumped.map(({ id }) => id), ['low']);
});

test('a later wake only pushes blocks it overlaps', () => {
  const day = { blocks: [
    block('early', 30, { restackStart: 480, restackUntil: 510 }),
    block('next', 30, { restackStart: 530, restackUntil: 560 }),
    block('later', 60, { restackStart: 720, restackUntil: 780 }),
  ] };
  const result = layoutDay(applyWake(day, '08:15'));
  assert.deepEqual(times(result), [['early', 495, 525], ['next', 530, 560], ['later', 720, 780]]);
});

test('starting at the first block keeps the displayed day, including the evening routine', () => {
  const day = { wake: '09:00', imported: true, blocks: [
    block('first', 30, { importedStart: 555 }),
    block('back to back', 30, { importedStart: 585 }),
    block('event', 60, { importedStart: 829, pinned: '13:49' }),
    block('screens off', 60, { importedStart: 1320, text: 'Screens off · read, walk or paper' }),
  ] };
  const changed = applyWake(day, '09:15');
  assert.equal(changed.wake, '09:15');
  assert.deepEqual(times(layoutDay(changed)), times(layoutDay(day)));
  assert.deepEqual(layoutDay(changed).bumped, []);
});

test('a later wake fills the morning gap and leaves the rest of the displayed day alone', () => {
  const day = { wake: '09:00', imported: true, blocks: [
    block('first', 30, { importedStart: 540 }),
    block('second', 30, { importedStart: 575 }),
    block('after gap', 30, { importedStart: 660 }),
    block('back to back', 30, { importedStart: 690 }),
    block('screens off', 60, { importedStart: 1320 }),
  ] };
  const result = layoutDay(applyWake(day, '09:15'));
  assert.deepEqual(times(result), [
    ['first', 555, 585], ['second', 590, 620], ['after gap', 660, 690],
    ['back to back', 690, 720], ['screens off', 1320, 1380],
  ]);
  assert.deepEqual(result.bumped, []);
});

test('a later wake uses only the needed minutes of an unpinned buffer', () => {
  const day = { wake: '09:00', imported: true, blocks: [
    block('first', 30, { importedStart: 540 }),
    block('buffer', 30, { importedStart: 570, kind: 'buffer' }),
    block('next', 30, { importedStart: 600 }),
  ] };
  const result = layoutDay(applyWake(day, '09:15'));
  assert.deepEqual(times(result), [['first', 555, 585], ['buffer', 585, 600], ['next', 600, 630]]);
  assert.deepEqual(result.bumped, []);
  const consumed = applyWake(day, '09:30');
  assert.deepEqual(times(layoutDay(consumed)), [['first', 570, 600], ['next', 600, 630]]);
  assert.equal(consumed.blocks.some(({ id }) => id === 'buffer'), false);
  assert.deepEqual(times(layoutDay(applyWake(day, '09:35'))), [['first', 575, 605], ['next', 610, 640]]);
});

test('a pushed routine can move past screens-off', () => {
  const day = { wake: '22:00', blocks: [
    block('screens off', 60, { restackStart: 1320, text: 'Screens off · read, walk or paper' }),
  ] };
  const result = layoutDay(applyWake(day, '22:15'));
  assert.deepEqual(times(result), [['screens off', 1335, 1395]]);
  assert.deepEqual(result.bumped, []);
});

test('a bumped block already stored on the shelf is not listed as a second bump', () => {
  const day = {
    blocks: [block('screens off', 60, { shelf: true, bumped: true })],
    pinLayout: { blocks: [], bumped: ['screens off'] },
  };
  assert.deepEqual(layoutDay(day).bumped, []);
});

test('a block placed at a time without a pin keeps that time until the stack is re-timed', () => {
  const day = { blocks: [block('lunch', 50, { pinned: '11:30', tier: 'fixed' }), block('free', 30)] };
  const dropped = block('drop', 45, { pinned: null });
  const updated = placeInDay(day, [...day.blocks, dropped], dropped, 14 * 60);
  const layout = layoutDay(updated);
  assert.deepEqual(times(layout).find(([id]) => id === 'drop'), ['drop', 840, 885]);
  assert.equal(layout.blocks.find((item) => item.id === 'drop').pinned, null);
});

test('deleting or resizing a block leaves every other block at the time it showed', () => {
  const day = toggleBlockPin({ wake: '07:00', blocks: [
    block('breakfast', 30), block('commute', 46, { restackStart: 809 }), block('cardio', 55, { pinned: '14:15' }),
  ] }, 'cardio', '14:15');
  const deleted = lockShownTimes(day, day.blocks.filter(({ id }) => id !== 'cardio'));
  assert.deepEqual(times(layoutDay(deleted)), [['breakfast', 420, 450], ['commute', 809, 855]]);
  const resized = lockShownTimes(day, day.blocks.map((b) => b.id === 'breakfast' ? { ...b, size: 90 } : b));
  assert.deepEqual(times(layoutDay(resized)), [['breakfast', 420, 510], ['commute', 809, 855], ['cardio', 855, 910]]);
});

test('placing a block on others pushes them down, around pins, and leaves earlier blocks alone', () => {
  const day = { blocks: [
    block('early', 30, { restackStart: 480 }), block('one', 30), block('two', 60, { restackStart: 600 }),
    block('three', 30, { restackStart: 660 }), block('pin', 30, { pinned: '11:30' }), block('later', 30, { restackStart: 800 }),
  ] };
  const placed = placeInDay(day, day.blocks, day.blocks[1], 610);
  assert.deepEqual(times(layoutDay(placed)),
    [['early', 480, 510], ['one', 610, 640], ['pin', 690, 720], ['two', 720, 780], ['three', 780, 810], ['later', 810, 840]]);
});

test('growing a block pushes the next one down', () => {
  const day = { blocks: [block('one', 30, { restackStart: 600 }), block('two', 30, { restackStart: 630 })] };
  const grown = lockShownTimes(day, day.blocks.map((b) => b.id === 'one' ? { ...b, size: 60 } : b), 'one');
  assert.deepEqual(times(layoutDay(grown)), [['one', 600, 660], ['two', 660, 690]]);
});

test('routine, meals and buffers can run straight into the next session', () => {
  const blocks = ['routine', 'meal', 'buffer'].map(kind => block(kind, 45, { kind }));
  blocks.push(block('short', 34), block('long', 35), block('last', 5));
  assert.deepEqual(layoutDay({ wake: '07:00', blocks }).blocks.map(item => item.start), [420, 465, 510, 555, 594, 639]);
});

test('after Dinner practice fits only with an explicit skipped break', () => {
  const day = { blocks: [block('meal', 65, { kind: 'meal', pinned: '17:00' }), block('gym', 60, { pinned: '18:30' })] };
  const stack = layoutDay(day).blocks;
  const practice = block('practice', 35);
  assert.equal(fitTimelineDrop(stack, practice, 1085), null);
  assert.equal(fitTimelineDrop(stack, practice, 1085, true).duration, 25);
  assert.equal(fitTimelineDrop(stack, practice, 1086, true), null);
  assert.equal(fitTimelineDrop(stack, { ...practice, duration: 25, originalDuration: 35 }, 1086, true), null);
  assert.equal(fullOpening(stack, practice, 1085, 1440, 1085), 1180);
  assert.equal(fullOpening([], practice, 420, 1320, 420), 420);
});

test('a drop shifts flexible work around a pin before shortening the dragged session', () => {
  const stack = [
    { ...block('work', 30), start: 600, until: 630 },
    { ...block('fixed', 20, { pinned: '10:50' }), start: 650, until: 670 },
  ];
  const fit = fitTimelineDrop(stack, block('practice', 35), 600);
  assert.equal(fit.duration, 35);
  assert.deepEqual(times({ blocks: fit.timed }), [['work', 675, 705], ['fixed', 650, 670]]);
  assert.equal(fitTimelineDrop(stack, block('practice', 35), 611).duration, 34);
  assert.equal(fitTimelineDrop(stack, block('practice', 35), 651), null);
});

test('events can touch either edge of routines, meals and buffers', () => {
  const event = block('event', 45);
  for (const fields of [{ text: 'Shower and read' }, { kind: 'routine' }, { kind: 'meal' }, { kind: 'buffer' }]) {
    const anchor = { ...block('anchor', 30, fields), pinned: '22:00', start: 1320, until: 1350 };
    assert.equal(fitTimelineDrop([anchor], event, 1275).duration, 45);
    assert.equal(fitTimelineDrop([anchor], event, 1350).duration, 45);
    assert.equal(fullOpening([anchor], event, 1275, 1350, 1275), 1275);
    const task = { ...event, start: 420, until: 465, pinned: '07:00' };
    assert.equal(fitTimelineDrop([task], anchor, 465).duration, 30);
    assert.deepEqual(layoutDay({ wake: '07:00', blocks: [event, block('middle', 30, fields), block('last', 45)] }).blocks
      .map(item => item.start), [420, 465, 495]);
  }
});

test('resizing uses the opening below first, then above, for pinned and unpinned blocks', () => {
  for (const pinned of [null, '21:09']) {
    const buffer = block('Buffer', 45, { pinned, restackStart: 1269 });
    const day = { blocks: [block('before', 20, { restackStart: 1210 }), buffer,
      block('Shower and read', 60, { pinned: '22:00' })] };
    const window = resizeWindow(day, buffer.id);
    assert.deepEqual(fitResize(window, 48), { start: 1269, until: 1317 });
    assert.deepEqual(fitResize(window, 100), { start: 1230, until: 1320 });
    const range = fitResize(window, 70);
    const updated = resizeDayBlock(day, buffer, range);
    const expected = [['before', 1210, 1230], ['Buffer', 1250, 1320], ['Shower and read', 1320, 1380]];
    assert.deepEqual(times(layoutDay(updated)), expected);
    assert.deepEqual(times(layoutDay({ ...updated, pinLayout: undefined })), expected);
    assert.equal(updated.blocks[1].pinned, pinned && '20:50');
  }
});

test('resizing can recover a saved overlap and grow upward at midnight', () => {
  const buffer = block('Buffer', 70, { pinned: '21:09' });
  const day = { blocks: [buffer, block('Shower', 60, { pinned: '22:00' })] };
  assert.deepEqual(fitResize(resizeWindow(day, buffer.id), 70), { start: 1250, until: 1320 });
  const late = { blocks: [block('late', 25, { pinned: '23:35' })] };
  assert.deepEqual(fitResize(resizeWindow(late, 'late'), 60), { start: 1380, until: 1440 });
});

test('a drag near the bottom of Study 454 lands after its break regardless of the grab offset', () => {
  const task = block('next study', 47);
  for (const pinned of [null, '18:15']) {
    const study = { ...block('Study 454', 75, { pinned }), start: 1095, until: 1170 };
    const stack = [study, { ...block('later', 30, { pinned: '20:45' }), start: 1245, until: 1275 }];
    const drop = (item, pointer, top) => arrangeTimelineDrop(stack, item,
      timelineDropPlace(stack, pointer, snapTimelineDrop(stack, item, pointer, top, 420)), 420);
    for (const [pointer, top] of [[1155, 1151], [1169, 1170], [1172, 1151], [1177, 1172], [1170, 1170]]) {
      const fit = drop(task, pointer, top);
      assert.equal(fit.start, 1180);
      assert.equal(fit.duration, 47);
    }
    assert.equal(drop(task, 1188, 1185).start, 1185);
    assert.equal(drop(block('Dinner', 45, { kind: 'meal' }), 1155, 1151).start, 1170);
  }
});

test('dropping on a block inserts before its upper half or after its lower half', () => {
  const deer = block('deer project', 90);
  for (const pinned of [null, '14:15']) {
    const stack = [
      { ...block('Upload travel photos', 45), start: 810, until: 855 },
      { ...block('Workout', 60, { pinned }), start: 855, until: 915 },
    ];
    const place = (pointer) => timelineDropPlace(stack, pointer, pointer);
    assert.deepEqual(place(870), { before: 'Workout' });
    assert.deepEqual(place(900), { after: 'Workout' });
    assert.deepEqual(place(930), { at: 930 });

    const after = arrangeTimelineDrop(stack, deer, place(900), 420);
    assert.deepEqual([after.start, after.until], [925, 1015]);
    assert.deepEqual(times({ blocks: after.timed }), times({ blocks: stack }));

    const before = arrangeTimelineDrop(stack, deer, place(870), 420);
    if (pinned) assert.equal(before, null);
    else {
      assert.deepEqual([before.start, before.until], [865, 955]);
      assert.deepEqual(times({ blocks: before.timed }), [['Upload travel photos', 810, 855], ['Workout', 965, 1025]]);
    }
  }
});

test('quick-add pulls a time and length out of the title', () => {
  assert.deepEqual(parseQuickAdd('gym 5pm 1h'), { text: 'gym', start: 17 * 60, duration: 60 });
  assert.deepEqual(parseQuickAdd('call mom 30m'), { text: 'call mom', duration: 30 });
  assert.deepEqual(parseQuickAdd('study 454 9-11'), { text: 'study 454', start: 9 * 60, duration: 120 });
  assert.deepEqual(parseQuickAdd('lab 2:30pm 90m'), { text: 'lab', start: 14 * 60 + 30, duration: 90 });
  assert.deepEqual(parseQuickAdd('run at 5 for 1.5h'), { text: 'run', start: 17 * 60, duration: 90 });
  assert.deepEqual(parseQuickAdd('meeting 17:00 45 min'), { text: 'meeting', start: 17 * 60, duration: 45 });
  assert.deepEqual(parseQuickAdd('read 1h30m'), { text: 'read', duration: 90 });
  assert.deepEqual(parseQuickAdd('class 11-1pm'), { text: 'class', start: 11 * 60, duration: 120 });
  assert.deepEqual(parseQuickAdd('dinner 6-7'), { text: 'dinner', start: 18 * 60, duration: 60 });
});

test('quick-add leaves numbers that are not times alone', () => {
  assert.deepEqual(parseQuickAdd('study 454'), { text: 'study 454' });
  assert.deepEqual(parseQuickAdd('ECE 454 lab 3'), { text: 'ECE 454 lab 3' });
  assert.deepEqual(parseQuickAdd('call 911'), { text: 'call 911' });
  assert.deepEqual(parseQuickAdd('5pm'), { text: '5pm' });
  assert.deepEqual(parseQuickAdd(''), { text: '' });
});

test('template blocks fit around blocks already on the day instead of pushing them', () => {
  const anchor = (id, start, size, kind) => block(id, size, { kind, templateAnchor: true, restackStart: start, restackUntil: start + size });
  const kept = [block('foosim', 30, { restackStart: 1146 }), block('prelab', 55, { restackStart: 1255 })];
  const fitted = fitTemplateAnchors(kept, [anchor('buffer', 1260, 60, 'buffer'), anchor('shower', 1320, 60, 'routine')]);
  assert.deepEqual(fitted.map(({ id, restackStart, restackUntil }) => [id, restackStart, restackUntil]), [['shower', 1320, 1380]]);
  const trimmed = fitTemplateAnchors([block('prelab', 30, { restackStart: 1255 })], [anchor('buffer', 1260, 60, 'buffer')]);
  assert.deepEqual(trimmed.map(({ restackStart, duration }) => [restackStart, duration]), [[1285, 35]]);
  const moved = fitTemplateAnchors([block('study', 60, { restackStart: 1300 })], [anchor('shower', 1320, 60, 'routine')]);
  assert.deepEqual(moved.map(({ restackStart }) => restackStart), [1240]);
});

test('automatic kind spots exercise and travel from the name, and ignores retired kinds', () => {
  const kind = (text, fields) => blockKind({ text, ...fields });
  for (const text of ['gym + run + shower', 'Run 35m + shower', 'intramurals', 'tmu scrim', 'prac', 'throw', 'Afternoon cardio', 'Upper apt', 'Legs', 'Easy bike', 'Walk', 'Evening walk']) {
    assert.equal(kind(text), 'exercise', text);
  }
  for (const text of ['Travel to game', 'Go + settle', 'commute home', 'TTC to campus', 'Uber to airport']) {
    assert.equal(kind(text), 'travel', text);
  }
  for (const text of ['AI tutor: fix run loop', 'ECE454 Lab 3', 'Upload travel photos', 'deer: compute + parts request list']) {
    assert.notEqual(kind(text), 'travel', text);
    assert.notEqual(kind(text), 'exercise', text);
  }
  assert.equal(kind('Exam prep'), 'study');
  assert.equal(kind('Welding', { kind: 'event' }), '');
  assert.equal(kind('Go + settle', { kind: 'prep' }), 'travel');
  assert.equal(kind('Almost done: finish it'), '');
  assert.equal(kind('Almost done: study', { kind: 'almost' }), 'study');
});

test('a walk to somewhere needs no break', () => {
  const day = { wake: '07:00', blocks: [block('study', 60), block('walk', 20, { text: 'Walk to campus' }), block('more', 60)] };
  assert.deepEqual(times(layoutDay(day)), [['study', 420, 480], ['walk', 480, 500], ['more', 500, 560]]);
});

test('a drop eats into the buffer after it instead of pushing later blocks', () => {
  const stack = [
    { ...block('345', 60, { kind: 'study' }), start: 1165, until: 1225 },
    { ...block('buffer', 90, { kind: 'buffer' }), start: 1230, until: 1320 },
    { ...block('shower', 60, { kind: 'routine' }), start: 1320, until: 1380 },
  ];
  const fit = fitTimelineDrop(stack, block('302', 45, { kind: 'study' }), 1235);
  assert.equal(fit.duration, 45);
  assert.deepEqual(fit.resized, { buffer: 40 });
  assert.deepEqual(fit.timed.find((item) => item.id === 'shower'), stack[2]);
  const gone = fitTimelineDrop([stack[0], { ...stack[1], until: 1290 }, { ...stack[2], start: 1290, until: 1350 }],
    block('302', 45, { kind: 'study' }), 1235);
  assert.deepEqual(gone.removed, ['buffer']);
  assert.equal(gone.timed.find((item) => item.id === 'shower').start, 1290);
});

test('a drop never pushes the last block past where the day ends', () => {
  const stack = [
    { ...block('345', 60, { kind: 'study' }), start: 1165, until: 1225 },
    { ...block('shower', 60, { kind: 'routine' }), start: 1350, until: 1410 },
  ];
  const short = fitTimelineDrop(stack, block('302', 120, { kind: 'study' }), 1235);
  assert.equal(short.duration, 115);
  assert.deepEqual(short.timed.find((item) => item.id === 'shower'), stack[1]);
  assert.equal(fitTimelineDrop(stack, block('302', 180, { kind: 'study' }), 1235), null);
});

test('dropping inside a packed run reorders it without moving anything outside', () => {
  const at = (b, start, until) => ({ ...b, start, until });
  const study = at(block('345', 90, { kind: 'study' }), 648, 738);
  const stack = [
    at(block('lab1', 35), 748, 783), at(block('lunch', 50, { kind: 'meal' }), 783, 833),
    at(block('lab2', 35), 833, 868), at(block('upload', 45), 878, 923),
  ];
  const fit = arrangeTimelineDrop(stack, study, { after: 'lab2' }, 420, false, study);
  assert.deepEqual([fit.start, fit.until], [778, 868]);
  assert.deepEqual(fit.timed.map(({ id, start, until }) => [id, start, until]),
    [['lab1', 648, 683], ['lunch', 683, 733], ['lab2', 733, 768], ['upload', 878, 923]]);
  assert.equal(reorderTimelineDrop([...stack.slice(0, 3), at(block('upload', 45), 900, 945)], study, { after: 'upload' }), null);
});

test('goal colours stay put when goals are ticked off', () => {
  const goal = (id, createdAt, deletedAt = null) => ({ id, createdAt, deletedAt });
  const palette = ['a', 'b', 'c'];
  const live = [goal('one', '2026-01-01'), goal('two', '2026-01-02'), goal('three', '2026-01-03')];
  const before = stickyGoalColours(live, palette);
  const after = stickyGoalColours([{ ...live[0], deletedAt: '2026-02-01' }, live[1], live[2]], palette);
  assert.deepEqual([...after], [...before]);
  // A goal added after one is done reuses its colour.
  const next = stickyGoalColours([goal('one', '2026-01-01', '2026-02-01'), live[1], live[2], goal('four', '2026-03-01')], palette);
  assert.equal(next.get('four'), 'a');
});

test('splitLength takes a length off the end of a title', () => {
  assert.deepEqual(splitLength('311 m2 mock 30 min'), { title: '311 m2 mock', length: '30 min', minutes: 30 });
  assert.equal(splitLength('read (1h 30m)').minutes, 90);
  assert.equal(splitLength('read for 20m').title, 'read');
  assert.equal(splitLength('311 m2 mock'), null);
  assert.equal(splitLength('30 min'), null);
  assert.equal(splitLength('walk 10 min then read'), null);
});

test('names workouts from how blocks are titled', () => {
  const cases = {
    'upper': 'Upper', 'Upper gym': 'Upper', 'upper at AC': 'Upper', 'legs': 'Legs', 'lower apt': 'Legs',
    'ultimate intra': 'Ulti', 'TUC dropin': 'Ulti', 'drop in': 'Ulti', 'long run': 'Long run', 'intervals': 'Intervals',
    'tempo 5k': 'Tempo', 'sprints': 'Sprints', 'easy run': 'Easy run', 'run 5k': 'Run', 'easy bike': 'Bike',
    'zone 2 bike': 'Zone 2', 'gym': 'Gym', 'swim': 'Swim',
    'Commute home': '', 'bike to school': '', 'run errands': '', 'Wash up and stretch': '', 'Study 345': '', 'Lunch': '',
  };
  for (const [text, name] of Object.entries(cases)) assert.equal(workoutName(text), name, text);
});

test('lists each day workout once each, in time order', () => {
  assert.equal(dayWorkouts([
    { text: 'easy bike', start: 1000 }, { text: 'Lunch', start: 675 }, { text: 'upper gym', start: 600 },
    { text: 'upper finisher', start: 1100 }, { text: 'ulti', shelf: true },
  ]), 'Upper, Bike, Ulti');
  assert.equal(dayWorkouts([{ text: 'Study 311', start: 600 }]), '');
});

test('totals the week training by zone 2, hard and strength', () => {
  assert.deepEqual(weekTraining([
    { text: 'Zone 2 bike', start: 600, until: 660 }, { text: 'Long run', start: 900, until: 990 },
    { text: 'Upper', start: 1000, until: 1060 }, { text: 'Bike to school', start: 480, until: 500 }, { text: 'Study 345', start: 700, until: 800 },
    { text: 'Zone 2', shelf: true, size: 45 },
    { text: 'Long run to get knives', start: 1100, until: 1190 }, { text: 'Throw', start: 1200, until: 1230 },
  ]), [['Zone 2', 315], ['Strength', 60]]);
});

const run = { id: 'w1', sport: 'Run', date: '2027-01-12', title: 'Easy', km: 4, minutes: 0, start: '11:15' };

test('Stride accepts unfinished workouts only and keeps private details out of the planner', () => {
  const sessions = trainingSessions({ workouts: [{ ...run, note: 'private' }, { ...run, done: true }] });
  assert.deepEqual(sessions, [{ id: 'w1', date: run.date, sport: 'Run', text: 'Easy run 4 km', start: '11:15',
    km: 4, duration: 30, estimated: true }]);
  for (const fields of [{ date: '2027-02-29' }, { start: '25:00' }, { km: -1 }, { minutes: '60' }]) {
    assert.throws(() => trainingSessions({ workouts: [{ ...run, ...fields }] }));
  }
  assert.throws(() => trainingSessions({ workouts: [run, run] }));
});

test('Stride import keeps pasted times and shelves only conflicts or untimed sessions', () => {
  const [session] = trainingSessions({ workouts: [run] });
  const day = { imported: true, blocks: [block('class', 60, { importedStart: 615 })] };
  const added = addTraining(day, session, 'run');
  assert.deepEqual(times(layoutDay(added.day)), [['class', 615, 675], ['run', 675, 705]]);
  assert.equal(day.blocks.length, 1);
  for (const start of ['11:10', '11:35', '23:45', '']) {
    const extra = addTraining(added.day, { ...session, start }, 'second');
    assert.equal(extra.block.shelf, true);
    assert.deepEqual(times(layoutDay(extra.day)), times(layoutDay(added.day)));
  }
});

test('Stride respects explicit duration and classifies race and half marathon efforts', () => {
  for (const title of ['Toronto Half Marathon', 'HM effort']) {
    const [session] = trainingSessions({ workouts: [{ ...run, title, minutes: 50 }] });
    const { day } = addTraining({ blocks: [] }, session, 'r');
    assert.deepEqual(weekTraining(layoutDay(day).blocks), [['Hard', 50]]);
  }
});
