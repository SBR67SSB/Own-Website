const storageKey = 'sbr67-guestbook-v1';

// Storage adapter: replace list/add with remote service calls when a shared guestbook is wanted.
const guestbookStore = {
  async list() {
    try { const entries = JSON.parse(localStorage.getItem(storageKey) || '[]'); return Array.isArray(entries) ? entries : []; } catch { return []; }
  },
  async add(entry) {
    const entries = await this.list();
    entries.unshift(entry);
    localStorage.setItem(storageKey, JSON.stringify(entries.slice(0, 30)));
    return entries;
  },
};

export function initGuestbook() {
  const form = document.querySelector('#guestbook-form');
  const list = document.querySelector('#guestbook-list');
  const hint = document.querySelector('#guestbook-hint');
  if (!form || !list) return;

  function render(entries) {
    list.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement('li'); empty.className = 'guestbook-empty'; empty.textContent = 'No notes yet. Leave the first one?'; list.append(empty); return;
    }
    for (const entry of entries) {
      const item = document.createElement('li');
      const name = document.createElement('strong'); name.textContent = entry.name;
      const message = document.createElement('span'); message.textContent = entry.message;
      const time = document.createElement('time'); time.dateTime = entry.at; time.textContent = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(entry.at));
      item.append(name, message, time); list.append(item);
    }
  }

  guestbookStore.list().then(render);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim().slice(0, 28);
    const message = String(data.get('message') || '').trim().slice(0, 140);
    if (!name || !message) return;
    try {
      const entries = await guestbookStore.add({ name, message, at: new Date().toISOString() });
      render(entries); form.reset();
      if (hint) hint.textContent = 'Saved on this device.';
    } catch {
      if (hint) hint.textContent = 'Could not save here. Try again.';
    }
  });
}
