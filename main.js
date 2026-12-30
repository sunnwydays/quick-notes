// ---------- startup ----------

// A reload can leave us on an old history entry; always start from home, with
// the address cleaned, so a Transfer or list address opens on top of home.
const hashPad = padFromHash();
const hashList = listFromHash();
history.replaceState(null, '', location.pathname + location.search);
render(null);

// Reopen an unsaved draft if the app was closed mid-note.
try {
  const draft = JSON.parse(localStorage.getItem(DRAFT_KEY));
  const cat = draft && (RENAMED[draft.cat] || draft.cat);
  if (draft && cleanText(draft.text) && (cat === AUTO || categoryNames().includes(cat))) {
    textarea.value = draft.text;
    go({ view: 'edit', cat });
  }
} catch {}

if (hashPad >= 0) go({ view: 'transfer', pad: hashPad }, padHash(hashPad));
if (hashList) openCategory(hashList);

// An update reloaded the page while Workout was open.
if (sessionStorage.getItem(REOPEN_KEY)) {
  sessionStorage.removeItem(REOPEN_KEY);
  if (!current) go({ view: 'workout' });
}

sync();

// Ask the browser not to auto-clear our storage when space runs low.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', () => reloadForUpdate());
  navigator.serviceWorker.register('sw.js');
}
