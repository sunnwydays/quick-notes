// ---------- workout ----------
// The workouts to look at in the gym, one day at a time. To change them, edit
// WORKOUTS below. Each exercise is its name, then any alternatives;
// a plain string is a header.
const WORKOUTS = {
  Upper: {
    A: [
      ['Incline dumbbell bench press'],
      ['Weighted pull-ups', 'One-arm assisted pull-ups'],
      ['Chest flies', 'Tricep extensions'],
      ['Chest-supported DB rows', 'One-arm machine pulls', 'Bicep curls'],
      ['Shoulder raise'],
    ],
    B: [
      ['Bench press'],
      ['Weighted pull-ups', 'One-arm assisted pull-ups'],
      ['Dips', 'Tricep extensions'],
      ['Chest-supported DB rows', 'One-arm machine pulls', 'Bicep curls'],
      ['Lateral raises'],
    ],
  },
  Legs: {
    A: [['Squats'], ['RDLs'], ['Hack squats'], ['Leg curl'], ['Calf raise'], ['Tib raise'], ['Pallof press / Woodchops'], ['Copenhagen planks']],
    B: [['Power clean'], ['Bulgarian split squats'], ['Nordic curls'], ['Calf raise'], ['Copenhagen planks']],
  },
  Physio: {
    '': [
      'Knee',
      ['Banded internal knee rotation single-leg step-down'],
      ['Single-leg Spanish squats'],
      ['Leg extension iso holds'],
      ['Backward uphill treadmill walk'],
      'McGill big 3',
      ['McGill curl-up'],
      ['Side plank'],
      ['Bird dog'],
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
  const list = WORKOUTS[tab][day];
  if (list.some((ex) => Array.isArray(ex) && ex.length > 1)) {
    const toggle = workoutButton('Alternatives', alts, () => { workoutView.alts = !alts; });
    toggle.className = 'alts';
    $('workout-days').append(toggle);
  }
  $('workout-list').replaceChildren(
    ...list.map((ex) => {
      const item = document.createElement('li');
      if (typeof ex === 'string') {
        item.className = 'head';
        item.textContent = ex;
        return item;
      }
      const [name, ...others] = ex;
      item.textContent = name;
      if (alts && others.length) {
        const or = document.createElement('small');
        or.textContent = `or ${others.join(', ').toLowerCase()}`;
        item.append(or);
      }
      return item;
    }),
  );
}
