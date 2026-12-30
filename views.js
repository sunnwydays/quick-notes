// ---------- views ----------
// Each screen is a <section>. Opening one pushes a history entry so the
// Android back button returns to the previous screen instead of closing the app.

let current = null; // null = home, or {view, cat}

// sw.js says when it has fetched a newer copy of the app than the one this page
// loaded. Reload to pick it up, but only where nothing is lost: on home with no
// search typed, on Workout with nothing selected (main.js reopens it), or on
// Transfer once its text is saved. Elsewhere it waits for the next time we're home.
const REOPEN_KEY = 'quicknotes-reopen';
let updateReady = false;
let reloadTimer = null;

function reloadForUpdate(delay = 2000) {
  updateReady = true;
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    const onTransfer = current && current.view === 'transfer';
    const onWorkout = current && current.view === 'workout';
    if (onWorkout && getSelection().isCollapsed) {
      sessionStorage.setItem(REOPEN_KEY, 'workout');
      location.reload();
    } else if (onTransfer ? padBox.value === padSaved : !current && !$('search').value) location.reload();
    else if (onTransfer || onWorkout || !current) reloadForUpdate(5000);
  }, delay);
}

function show(id) {
  for (const s of document.querySelectorAll('body > section')) s.hidden = s.id !== id;
}

function render(state) {
  current = state;
  hideUndo();
  if (!state) {
    show('home'); // first, so renderHome can measure the free height (fitGlance)
    renderHome();
    if (updateReady) reloadForUpdate();
  } else if (state.view === 'edit') {
    setLabel($('editor-title'), state.cat);
    // Enter adds the note, except in a schedule, where it starts a new line.
    textarea.enterKeyHint = state.cat === SCHEDULE ? 'enter' : 'send';
    $('editor-tools').hidden = state.cat === SCHEDULE;
    renderRecent(state.cat);
    show('editor');
    fitText(true);
  } else if (state.view === 'entries') {
    renderEntries(state.cat, true);
    show('entries');
  } else if (state.view === 'transfer') {
    if (state.pad !== undefined) padIndex = state.pad;
    renderTransfer();
    show('transfer');
  } else if (state.view === 'workout') {
    renderWorkout();
    show('workout');
  } else if (state.view === 'login') {
    show('login');
  } else if (state.view === 'help') {
    show('help');
  }
  window.scrollTo(0, 0);
}

// Redraw the current screen after a sync brought in changes. In the editor only
// the recent notes above the text box are redrawn, so nothing jumps while typing.
function refreshView() {
  if (!current) renderHome();
  else if (current.view === 'entries') renderEntries(current.cat);
  else if (current.view === 'edit') renderRecent(current.cat);
  else if (current.view === 'transfer') renderTransfer();
}

// url is optional: a screen with an address of its own, like #transfer/2.
function go(state, url) {
  history.pushState(state, '', url);
  render(state);
}

window.addEventListener('popstate', (e) => {
  if (current && current.view === 'transfer') savePad();
  if (current && current.view === 'edit') {
    if (commitEditor()) sync();
    // Saved notes that were already there: say so on the screen we go back to.
    if (skippedMessage() && !pendingUndo) pendingUndo = [skippedMessage()];
  }
  render(e.state);
  // Discard leaves the editor through history.back(), so its Undo can only be
  // shown once the home screen has rendered.
  if (pendingUndo) {
    showUndo(...pendingUndo);
    pendingUndo = null;
  }
});

for (const btn of document.querySelectorAll('.back')) {
  btn.addEventListener('click', () => history.back());
}

// ---------- undo ----------
// Deleting a note or discarding a draft happens straight away, with an Undo
// banner instead of a confirm dialog. Only the latest action can be undone, and
// the banner goes away when the screen changes, or with its × or a sideways swipe.

let undoAction = null;
let pendingUndo = null; // [message, action] to show after the next popstate

// With no action it's just a message, with no Undo button (a note that was already there).
function showUndo(message, action = null) {
  undoAction = action;
  $('undo-msg').textContent = message;
  $('undo-btn').hidden = !action;
  $('undo-bar').hidden = false;
}

function hideUndo() {
  undoAction = null;
  $('undo-bar').hidden = true;
}

$('undo-btn').addEventListener('click', () => {
  const action = undoAction;
  hideUndo();
  action();
});
$('undo-close').addEventListener('click', hideUndo);
// Using the banner leaves the text box focused, so the keyboard stays up.
$('undo-bar').addEventListener('mousedown', (e) => e.preventDefault());
