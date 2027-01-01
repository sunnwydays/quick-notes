// ---------- workout ----------
// The workouts to look at in the gym, one day at a time. To change them, edit
// WORKOUTS below. A day is a list of groups, shown as alternating bands; the
// exercises in one group can be done as a pair. A group can start with a number,
// its sets. An exercise is its name, or [name, ...alternatives], and the name can
// end in its reps, then a note: 'Dips | 6-10 | slow on the way down'.
const PULL_UPS = ['Weighted pull-ups | 5-8 | rest 90 s', 'One-arm assisted pull-ups'];
const DB_ROWS = ['Chest-supported DB rows | 8-12 | rest 75 s', 'One-arm machine pulls', 'Bicep curls'];
const WORKOUTS = {
  Upper: {
    A: [
      [3, 'Incline dumbbell bench press | 6-10 | rest 90 s', PULL_UPS],
      [3, ['Machine chest flies | 10-15 | rest 75 s', 'Tricep extensions'], DB_ROWS],
      [3, 'Dumbbell lateral raises | 12-15 | rest 60 s'],
    ],
    B: [
      [3, 'Bench press | 5-8 | rest 90 s', PULL_UPS],
      [3, ['Weighted dips | 5-8 | rest 75 s', 'Tricep extensions'], DB_ROWS],
      [3, 'Dumbbell lateral raises | 12-15 | rest 60 s'],
    ],
    Home: [
      [3, 'Tuck planche | 6-10 s', 'Tuck front lever | 6-10 s'],
      [3, 'Pull-ups | 5-8', 'Ring dips | 5-8'],
      [2, ['Archer rows | 6-12', 'Machine rows'], ['Pike push-ups | 6-12', 'Chest press']],
      [2, 'Chest flies | 12-15', 'Lateral raises | 12-15'],
      [1, 'Ring curls | 8-15', 'Ring tricep extensions | 8-15'],
    ],
    HQuick: [
      [3, 'Pull-ups | 5-8', 'Ring dips | 5-8'],
      [1, ['Archer rows | 6-12', 'Machine rows'], ['Pike push-ups | 6-12', 'Chest press']],
    ],
  },
  Legs: {
    A: [
      [2, 'Banded step-downs | 10/side'],
      [3, 'Squats | 5-6'],
      [3, '45° back extensions | 8-12 | hinge at the hips'],
      [3, 'Hack squats | 6-8', 'Seated calf raise | 8-12'],
      [2, 'Nordic curls | 4-6', 'Tib raise | 15-20'],
      [2, 'Copenhagen planks | 15-30 s/side', 'Pallof press / Woodchops | 8-12/side'],
    ],
    B: [
      [2, 'Banded step-downs | 10/side'],
      [4, 'Power clean | 3'],
      [3, 'Bulgarian split squats | 6-8/side'],
      [2, 'Nordic curls | 4-6'],
      [3, 'Back extensions | 8-12', 'Calf raise | 8-12'],
      [2, 'Copenhagen planks | 15-30 s/side', 'Pallof press / Woodchops | 8-12/side'],
    ],
    Home: [
      [4, 'Leg extension iso holds | 45 s/side'],
      [2, 'Banded step-downs | 9/side'],
      [3, 'Bulgarian split squats | 8-12/side'],
      [3, 'Ring hamstring curls | 8-12'],
      [2, 'Single-leg hamstring bridge | 10-15/side', 'Single-leg calf raise | 10-15/side'],
      [2, 'Copenhagen planks | 15-30 s/side', 'Side plank | 15-30 s/side'],
    ],
  },
  Full: {
    '': [
      [2, 'Banded step-downs | 10/side | rest 30 s'],
      [3, 'Squats | 5-6 | rest 3 min'],
      [3, 'Incline dumbbell bench press | 6-10 | rest 90 s', PULL_UPS],
      [2, 'Chest-supported DB rows | 8-12 | rest 60 s', 'Weighted dips | 5-8 | rest 90 s'],
      [2, '45° back extensions | 8-12 | hinge at the hips, rest 60 s', 'Dumbbell lateral raises | 12-15 | both arms, rest 60 s'],
      [2, 'Leg extension iso holds | 45 s/side | switch in 15 s, rest 30 s after both'],
    ],
  },
  Physio: {
    '': [
      [4, ['Leg extension iso holds | 45 s/side', 'Single-leg Spanish squats']],
      [3, 'Banded internal knee rotation single-leg step-down | 9/side'],
      [3, 'Side plank | 10 s/side | 5 holds, then 3, then 1', 'Bird dog | 10 s/side | 5 holds, then 3, then 1', 'McGill curl-up | 10 s | 5 holds, then 3, then 1'],
    ],
  },
  Sprint: {
    Track: [
      ['Jog and leg swings | 8 min'],
      ['A-skips | 2 × 20 m', 'B-skips | 2 × 20 m', 'Carioca | 2 × 20 m', 'High knees | 2 × 20 m'],
      [3, 'Build-ups (60, 75, 85%) | 40 m'],
      [5, '10 m starts | rest 2 min'],
      [3, 'Flying 20 m | rest 4 min'],
      ['Cool-down | 5 min'],
    ],
    Field: [
      ['Jog, leg swings and A-skips | 8 min'],
      [3, 'Build-ups | 40 m'],
      [4, '10 m starts | rest 2 min'],
      [4, 'Sprint 10 m, stop within 5 m | rest 60 s'],
      [4, 'Curves, 17 m (2 each way) | rest 2 min'],
      [4, 'Zigzag, 45°, 20 m | rest 60 s'],
      [6, '90° cuts (3 each leg) | rest 60 s'],
      [4, '180° chop stops (2 each leg) | rest 60 s'],
    ],
  },
};

// The tab, each tab's day and the Alternatives toggle stay as they were left, on this device.
const WORKOUT_KEY = 'quicknotes-workout';
const workoutView = { tab: 'Upper', days: {}, alts: false, ...readJSON(WORKOUT_KEY) };

function workoutButton(label, pressed, change) {
  const btn = document.createElement('button');
  btn.textContent = label;
  btn.setAttribute('aria-pressed', pressed);
  btn.addEventListener('click', () => {
    change();
    localStorage.setItem(WORKOUT_KEY, JSON.stringify(workoutView));
    renderWorkout();
  });
  return btn;
}

// An exercise as one line of copied text.
function workoutLine(name, sets, reps) {
  if (!sets) return reps ? `${name}: ${reps}` : name;
  const count = `${sets} ${sets === 1 ? 'set' : 'sets'}`;
  if (!reps) return `${name}: ${count}`;
  return reps.startsWith('rest') ? `${name}: ${count}, ${reps}` : `${name}: ${sets} × ${reps}`;
}

function renderWorkout() {
  setLabel($('workout-title'), WORKOUT);
  const { tab, alts } = workoutView;
  const days = Object.keys(WORKOUTS[tab]);
  const day = days.includes(workoutView.days[tab]) ? workoutView.days[tab] : days[0];
  $('workout-tabs').replaceChildren(
    ...Object.keys(WORKOUTS).map((t) => workoutButton(t, t === tab, () => { workoutView.tab = t; })),
  );
  $('workout-days').replaceChildren(
    ...(days.length > 1 ? days.map((d) => workoutButton(d, d === day, () => { workoutView.days[tab] = d; })) : []),
  );
  const groups = WORKOUTS[tab][day];
  if (groups.flat().some(Array.isArray)) {
    const toggle = workoutButton('Alternatives', alts, () => { workoutView.alts = !alts; });
    toggle.className = 'alts';
    $('workout-days').append(toggle);
  }
  $('workout-list').replaceChildren(
    ...groups.map((group) => {
      const item = document.createElement('li');
      const sets = typeof group[0] === 'number' ? group[0] : 0;
      const pair = document.createElement('div');
      pair.className = 'pair';
      const exercises = sets ? group.slice(1) : group;
      // A lone timed exercise, like a 10 min walk, shows its minutes where the set count goes.
      const mins = !sets && exercises.length === 1 && /^(\d+) min$/.exec([exercises[0]].flat()[0].split(' | ')[1]);
      pair.append(...exercises.map((ex) => {
        const [first, ...others] = [ex].flat();
        const [name, reps, note] = first.split(' | ');
        const row = document.createElement('div');
        row.className = 'exercise';
        const label = document.createElement('span');
        label.textContent = name;
        if (note) {
          const small = document.createElement('small');
          small.textContent = note;
          label.append(small);
        }
        const shown = alts && others.length ? `or ${others.join(', ').toLowerCase()}` : '';
        if (shown) {
          const or = document.createElement('small');
          or.textContent = shown;
          label.append(or);
        }
        const line = workoutLine(shown ? `${name} (${shown})` : name, sets, reps);
        row.dataset.copy = note ? `${line.replace(' × ', ' sets of ')} (${note})` : line;
        row.append(label);
        if (reps && !mins) {
          const count = document.createElement('b');
          count.textContent = reps;
          row.append(count);
        }
        return row;
      }));
      if (sets || mins) {
        const count = document.createElement('div');
        count.className = 'sets';
        const unit = document.createElement('small');
        unit.textContent = mins ? 'min' : sets === 1 ? 'set' : 'sets';
        count.append(mins ? mins[1] : sets, unit);
        item.append(count);
      }
      item.append(pair);
      return item;
    }),
  );
}

// Copying from the list writes a line for each exercise the selection overlaps, with a blank
// line between groups, rather than the screen's pieces each on a line of their own.
// It listens on the page so a selection can start outside the list, as Ctrl+A does.
document.addEventListener('copy', (e) => {
  if ($('workout').hidden || getSelection().isCollapsed) return;
  const list = $('workout-list');
  const range = getSelection().getRangeAt(0);
  // The text actually selected: a selection that only touches an edge picks up nothing there.
  const picked = [];
  const walker = document.createTreeWalker(list, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!range.intersectsNode(node)) continue;
    const text = node.data.slice(
      node === range.startContainer ? range.startOffset : 0,
      node === range.endContainer ? range.endOffset : node.length,
    ).trim();
    if (text) picked.push({ node, text });
  }
  // A word or two from inside one name copies as it is.
  if (picked.length === 1 && picked[0].text !== picked[0].node.data.trim()) return;
  const groups = [...list.children].map((li) => [...li.querySelectorAll('.exercise')]
    .filter((row) => picked.some(({ node }) => row.contains(node)))
    .map((row) => row.dataset.copy)
    .join('\n')).filter(Boolean);
  if (!groups.length) return;
  e.clipboardData.setData('text/plain', groups.join('\n\n'));
  e.preventDefault();
  e.stopPropagation(); // or the page-wide handler (entries.js) would overwrite it
}, true);
