// ---------- workout ----------
// The workouts to look at in the gym, one day at a time. To change them, edit
// WORKOUTS below. A day is a list of groups, shown as alternating bands; the
// exercises in one group can be done as a pair. A group can start with a number,
// its sets. An exercise is its name, or [name, ...alternatives], and the name can
// end in its reps: 'Dips | 6-10'.
const PULL_UPS = ['Weighted pull-ups | 5-8', 'One-arm assisted pull-ups'];
const DB_ROWS = ['Chest-supported DB rows | 8-12', 'One-arm machine pulls', 'Bicep curls'];
const WORKOUTS = {
  Upper: {
    A: [
      [3, 'Incline dumbbell bench press | 6-10', PULL_UPS],
      [3, ['Chest flies | 10-15', 'Tricep extensions'], DB_ROWS],
      [3, 'Shoulder raise | 12-15'],
    ],
    B: [
      [3, 'Bench press | 5-8', PULL_UPS],
      [3, ['Dips | 6-10', 'Tricep extensions'], DB_ROWS],
      [3, 'Lateral raises | 12-15'],
    ],
    Home: [
      [3, 'Tuck planche | 6-10 s', 'Tuck front lever | 6-10 s'],
      [3, 'Pull-ups | 5-8', 'Ring dips | 5-8'],
      [2, ['Archer rows | 6-12', 'Machine rows'], ['Pike push-ups | 6-12', 'Chest press']],
      [2, 'Chest flies | 12-15', 'Lateral raises | 12-15'],
      [1, 'Ring curls | 8-15', 'Ring tricep extensions | 8-15'],
    ],
    'Home quick': [
      [3, 'Pull-ups | 5-8', 'Ring dips | 5-8'],
      [1, ['Archer rows | 6-12', 'Machine rows'], ['Pike push-ups | 6-12', 'Chest press']],
    ],
  },
  Legs: {
    A: [
      ['Squats'],
      ['RDLs'],
      ['Hack squats', 'Calf raise'],
      ['Leg curl', 'Tib raise'],
      ['Copenhagen planks', 'Pallof press / Woodchops'],
    ],
    B: [
      ['Power clean'],
      ['Bulgarian split squats'],
      ['Nordic curls'],
      ['Back extensions', 'Calf raise'],
      ['Copenhagen planks', 'Pallof press / Woodchops'],
    ],
  },
  Physio: {
    '': [
      ['Backward uphill treadmill walk'],
      ['Banded internal knee rotation single-leg step-down', 'Side plank'],
      ['Single-leg Spanish squats', 'Bird dog'],
      ['Leg extension iso holds', 'McGill curl-up'],
    ],
  },
  Sprint: {
    Track: [
      ['Jog and leg swings: 8 min'],
      ['A-skips', 'B-skips', 'Carioca', 'High knees'],
      ['Build-ups: 3 (60, 75, 85%)'],
      ['10 m starts: 5 reps, 90 s rest'],
      ['Flying 20 m: 3 reps, 3 min rest'],
      ['Cool-down: 5 min'],
    ],
    Field: [
      ['Jog, leg swings and A-skips: 8 min'],
      ['Build-ups: 3'],
      ['10 m starts: 4 reps'],
      ['Sprint 10 m, stop within 5 m: 4 reps'],
      ['Curves: 2 each way'],
      ['Zigzag, 45°: 4 reps'],
      ['90° cuts: 3 each leg'],
      ['180° chop stops: 2 each leg'],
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
      pair.append(...(sets ? group.slice(1) : group).map((ex) => {
        const [first, ...others] = [ex].flat();
        const [name, reps] = first.split(' | ');
        const row = document.createElement('div');
        row.className = 'exercise';
        const label = document.createElement('span');
        label.textContent = name;
        if (alts && others.length) {
          const or = document.createElement('small');
          or.textContent = `or ${others.join(', ').toLowerCase()}`;
          label.append(or);
        }
        row.append(label);
        if (reps) {
          const count = document.createElement('b');
          count.textContent = reps;
          row.append(count);
        }
        return row;
      }));
      if (sets) {
        const count = document.createElement('div');
        count.className = 'sets';
        const unit = document.createElement('small');
        unit.textContent = sets === 1 ? 'set' : 'sets';
        count.append(sets, unit);
        item.append(count);
      }
      item.append(pair);
      return item;
    }),
  );
}
