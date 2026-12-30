// ---------- workout ----------
// The workouts to look at in the gym, one day at a time. To change them, edit
// WORKOUTS below. A day is a list of groups, shown as alternating bands; the
// exercises in one group can be done as a pair. An exercise is its name, or
// [name, ...alternatives].
const PULL_UPS = ['Weighted pull-ups', 'One-arm assisted pull-ups'];
const DB_ROWS = ['Chest-supported DB rows', 'One-arm machine pulls', 'Bicep curls'];
const WORKOUTS = {
  Upper: {
    A: [
      ['Incline dumbbell bench press', PULL_UPS],
      [['Chest flies', 'Tricep extensions'], DB_ROWS],
      ['Shoulder raise'],
    ],
    B: [
      ['Bench press', PULL_UPS],
      [['Dips', 'Tricep extensions'], DB_ROWS],
      ['Lateral raises'],
    ],
    Home: [
      ['Warm-up: 5 min'],
      ['Tuck planche: 3-4 × 6-10 s', 'Tuck front lever: 3-4 × 6-10 s'],
      ['Pull-ups: 3 × 5-8', 'Ring dips: 3 × 5-8'],
      [['Archer rows: 2 × 6-12', 'Machine rows'], ['Pike push-ups: 2 × 6-12', 'Chest press']],
      ['Chest flies: 2 × 12-15', 'Lateral raises: 2 × 12-15'],
      ['Optional ring curls: 1-2 × 8-15', 'Optional ring tricep extensions: 1-2 × 8-15'],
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
      item.append(...group.map((ex) => {
        const [name, ...others] = [ex].flat();
        const row = document.createElement('div');
        row.textContent = name;
        if (alts && others.length) {
          const or = document.createElement('small');
          or.textContent = `or ${others.join(', ').toLowerCase()}`;
          row.append(or);
        }
        return row;
      }));
      return item;
    }),
  );
}
