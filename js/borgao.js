import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const locations = {
  'moonwake-pier': { name: 'Moonwake Pier', caption: 'The water is dark glass. A small ferry waits with one lamp lit.' },
  'lantern-market': { name: 'Lantern Market', caption: 'Paper lanterns turn slowly over the empty stalls. One still has a price tag.' },
  'paper-grove': { name: 'Paper Grove', caption: 'Notes hang from the low branches. The newest one has no name on it.' },
};
const npcs = {
  aya: { name: 'Aya', place: 'moonwake-pier', label: 'FERRYPERSON' },
  sora: { name: 'Sora', place: 'lantern-market', label: 'LANTERN MAKER' },
  kumo: { name: 'Kumo', place: 'paper-grove', label: 'NOTE KEEPER' },
};

const $ = (selector) => document.querySelector(selector);
const text = (selector, value) => { const node = $(selector); if (node) node.textContent = value; };
let supabase;
let user;
let character;
let currentNpc = 'aya';
let presenceChannel;
let feedChannel;
let npcBusy = false;

function setMessage(node, message, tone = '') {
  if (!node) return;
  node.textContent = message;
  if (tone) node.dataset.tone = tone;
  else delete node.dataset.tone;
}

function setAuthMode(mode) {
  const signUp = mode === 'signup';
  $('#signin-form').hidden = signUp;
  $('#signup-form').hidden = !signUp;
  document.querySelectorAll('[data-auth-mode]').forEach((button) => {
    const active = button.dataset.authMode === mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });
  setMessage($('#auth-message'), signUp ? 'Choose a name that feels like them.' : 'Your character will be here when you return.');
}

function showSignedOut() {
  user = null;
  character = null;
  $('#world-app').hidden = true;
  $('#auth-shell').hidden = false;
  setMessage($('#auth-message'), 'Your character and password will be ready for next time.');
  if (presenceChannel && supabase) supabase.removeChannel(presenceChannel).catch(() => {});
  if (feedChannel && supabase) supabase.removeChannel(feedChannel).catch(() => {});
  presenceChannel = null;
  feedChannel = null;
}

async function ensureCharacter(authUser) {
  const { data: existing, error: readError } = await supabase
    .from('characters').select('*').eq('id', authUser.id).maybeSingle();
  if (readError) throw readError;
  let profile = existing;
  if (!profile) {
    const metadata = authUser.user_metadata || {};
    const name = String(metadata.character_name || 'New Traveller').trim().slice(0, 24);
    const trait = ['curious', 'dreamer', 'maker', 'quiet'].includes(metadata.trait) ? metadata.trait : 'curious';
    const { data, error } = await supabase.from('characters').insert({
      id: authUser.id,
      character_name: name.length >= 2 ? name : 'New Traveller',
      trait,
    }).select('*').single();
    if (error) throw error;
    profile = data;
    await addWorldUpdate('arrival', `${profile.character_name} found the way into Borgao.`, profile.current_location, profile.id);
  }
  let { data: privateState, error: stateError } = await supabase.from('character_state').select('*').eq('id', authUser.id).maybeSingle();
  if (stateError) throw stateError;
  if (!privateState) {
    const result = await supabase.from('character_state').insert({ id: authUser.id }).select('*').single();
    if (result.error) throw result.error;
    privateState = result.data;
  }
  return { ...profile, ...privateState };
}

async function loadWorld(authUser) {
  user = authUser;
  try {
    character = await ensureCharacter(authUser);
  } catch (error) {
    showSignedOut();
    setMessage($('#auth-message'), error.message?.includes('characters')
      ? 'The Borgao tables are not ready yet. Run supabase/schema.sql from the project README.'
      : error.message || 'Could not load your character.', 'error');
    return;
  }
  $('#auth-shell').hidden = true;
  $('#world-app').hidden = false;
  renderCharacter();
  renderLocation();
  renderNpc();
  renderJournal();
  await loadFeed();
  await loadEvent();
  startRealtime();
  startPresence();
}

function renderCharacter() {
  if (!character) return;
  text('#character-name', character.character_name);
  text('#character-trait', character.trait.replace('-', ' '));
  $('#profile-form').elements.characterName.value = character.character_name;
  $('#profile-form').elements.trait.value = character.trait;
}

function renderJournal() {
  const list = $('#journal-list');
  if (!list || !character) return;
  list.replaceChildren();
  const entries = character.journal || [];
  if (!entries.length) {
    const item = document.createElement('li');
    item.textContent = 'Your first steps will gather here.';
    list.append(item);
    return;
  }
  entries.slice().reverse().forEach((entry) => {
    const item = document.createElement('li');
    item.textContent = entry;
    list.append(item);
  });
}

async function appendJournal(entry) {
  const journal = [...(character.journal || []), `${new Date().toLocaleDateString()} — ${entry}`].slice(-30);
  const { data, error } = await supabase.from('character_state').update({ journal }).eq('id', user.id).select('*').single();
  if (error) return;
  character = { ...character, ...data };
  renderJournal();
}

function renderLocation() {
  if (!character) return;
  const location = locations[character.current_location] || locations['moonwake-pier'];
  text('#location-caption', location.caption);
  document.querySelectorAll('.map-place').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.location === character.current_location));
  });
  updatePresence();
}

function renderNpc() {
  const npc = npcs[currentNpc];
  document.querySelectorAll('.npc-card').forEach((button) => button.classList.toggle('selected', button.dataset.npc === currentNpc));
  text('#npc-presence', `${npc.name.toUpperCase()} / ${locations[npc.place].name.toUpperCase()}`);
  const bonds = character?.npc_bonds || {};
  text('#npc-bond', String(Math.max(0, Math.min(5, Number(bonds[currentNpc] || 0)))));
  const messages = character?.npc_history?.[currentNpc] || [];
  const container = $('#npc-messages');
  container.replaceChildren();
  if (!messages.length) {
    const hint = document.createElement('p');
    hint.className = 'conversation-hint';
    hint.textContent = currentNpc === 'aya' ? 'The lamp swings once in the salt wind.' : `A small light moves inside ${npc.name}’s workshop.`;
    container.append(hint);
  } else {
    messages.forEach((message) => {
      const line = document.createElement('p');
      line.className = `npc-message ${message.role === 'user' ? 'player-message' : 'bot-message'}`;
      line.textContent = message.text;
      container.append(line);
    });
    container.scrollTop = container.scrollHeight;
  }
  const choices = character?.npc_choices?.[currentNpc] || [];
  const choiceBox = $('#npc-choices');
  choiceBox.replaceChildren();
  if (choices.length) {
    choices.forEach((choice) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'npc-choice';
      button.textContent = choice;
      button.addEventListener('click', () => talkToNpc(choice));
      choiceBox.append(button);
    });
  } else {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'npc-choice';
    button.textContent = messages.length ? `Continue talking to ${npc.name}` : `Say hello to ${npc.name}`;
    button.addEventListener('click', () => talkToNpc(messages.length ? 'We keep talking.' : 'I approach and say hello.'));
    choiceBox.append(button);
  }
}

function renderFeed(items) {
  const feed = $('#update-feed');
  feed.replaceChildren();
  if (!items.length) {
    const empty = document.createElement('p');
    empty.className = 'quiet-copy';
    empty.textContent = 'The paths are quiet. Leave the first trace.';
    feed.append(empty);
    return;
  }
  for (const update of items) {
    const item = document.createElement('article');
    item.className = 'update-item';
    item.setAttribute('role', 'article');
    const meta = document.createElement('div');
    meta.className = 'update-meta';
    const author = document.createElement('strong');
    author.textContent = update.author?.character_name || 'A traveller';
    const date = document.createElement('time');
    date.dateTime = update.created_at;
    date.textContent = new Date(update.created_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    meta.append(author, date);
    const body = document.createElement('p');
    body.className = 'update-body';
    body.textContent = update.body;
    const place = document.createElement('span');
    place.className = 'update-location';
    place.textContent = locations[update.location]?.name || 'Borgao';
    item.append(meta, body, place);
    feed.append(item);
  }
}

async function loadFeed() {
  const { data, error } = await supabase.from('world_updates')
    .select('id,body,location,kind,created_at,author:characters!world_updates_author_id_fkey(character_name)')
    .order('created_at', { ascending: false }).limit(30);
  if (error) {
    renderFeed([]);
    setMessage($('#note-message'), 'The shared feed is not ready yet. Check the Supabase setup.', 'error');
    return;
  }
  renderFeed(data || []);
}

async function loadEvent() {
  if (!user) return;
  const progress = $('.event-progress-track');
  const { count, error } = await supabase.from('world_contributions').select('*', { count: 'exact', head: true }).eq('event_slug', 'first-light');
  if (error) return setMessage($('#event-status'), 'The shared request is quiet for now.');
  const total = Math.min(5, count || 0);
  const { data: own, error: ownError } = await supabase.from('world_contributions').select('id').eq('event_slug', 'first-light').eq('author_id', user.id).maybeSingle();
  text('#event-count', `${total} / 5 lights`);
  $('#event-progress-fill').style.width = `${total * 20}%`;
  progress?.setAttribute('aria-valuenow', String(total));
  const done = total >= 5;
  const contributed = !ownError && !!own;
  $('#contribute-button').disabled = done || contributed;
  $('#contribute-button').textContent = done ? 'The lantern is lit' : contributed ? 'Your light is there' : 'Leave your light';
  setMessage($('#event-status'), done ? 'The signal is glowing' : contributed ? 'One light from you' : 'A small town project');
}

function startRealtime() {
  if (feedChannel) supabase.removeChannel(feedChannel).catch(() => {});
  feedChannel = supabase.channel(`borgao-live-${user.id}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'world_updates' }, () => loadFeed())
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'world_contributions' }, () => loadEvent())
    .subscribe();
}

async function contributeToEvent() {
  if (!user) return;
  const button = $('#contribute-button');
  button.disabled = true;
  const { error } = await supabase.from('world_contributions').insert({ event_slug: 'first-light', author_id: user.id });
  if (error) {
    setMessage($('#event-status'), error.code === '23505' ? 'Your light is already there.' : 'Could not leave a light. Try again.', 'error');
    return loadEvent();
  }
  await addWorldUpdate('discovery', `${character.character_name} left a light for the signal lantern.`, 'moonwake-pier');
  await appendJournal('You left a light for the signal lantern at Moonwake Pier.');
  await loadEvent();
  await loadFeed();
}

async function addWorldUpdate(kind, body, location, authorId = user?.id) {
  if (!supabase || !authorId) return;
  const { error } = await supabase.from('world_updates').insert({ author_id: authorId, location, kind, body: body.slice(0, 200) });
  if (error) console.warn('Could not add Borgao trace:', error.message);
}

function startPresence() {
  if (presenceChannel) supabase.removeChannel(presenceChannel).catch(() => {});
  presenceChannel = supabase.channel('borgao-travellers', { config: { presence: { key: user.id } } });
  presenceChannel.on('presence', { event: 'sync' }, updatePresence).subscribe((status) => {
    if (status === 'SUBSCRIBED') {
      presenceChannel.track({ character_name: character.character_name, location: character.current_location });
    }
  });
}

function updatePresence() {
  if (!presenceChannel) return;
  const state = presenceChannel.presenceState();
  const people = Object.values(state).flat().filter((person) => person.character_name);
  const container = $('#online-players');
  container.replaceChildren();
  const local = people.filter((person) => person.location === character?.current_location);
  text('#online-count', `${local.length} here now`);
  if (!local.length) {
    const quiet = document.createElement('span');
    quiet.className = 'quiet-copy';
    quiet.textContent = 'The paths are quiet for now.';
    container.append(quiet);
    return;
  }
  local.forEach((person) => {
    const chip = document.createElement('span');
    chip.className = 'online-person';
    chip.textContent = person.character_name;
    container.append(chip);
  });
}

async function moveTo(location) {
  if (!character || !locations[location] || character.current_location === location) return;
  const previous = character.current_location;
  const { data, error } = await supabase.from('characters').update({ current_location: location, updated_at: new Date().toISOString() }).eq('id', user.id).select('*').single();
  if (error) return setMessage($('#note-message'), 'Could not save that move. Try again.', 'error');
  character = { ...character, ...data };
  renderLocation();
  await appendJournal(`You arrived at ${locations[location].name}.`);
  if (presenceChannel) await presenceChannel.track({ character_name: character.character_name, location });
  await addWorldUpdate('arrival', `${character.character_name} wandered in from ${locations[previous].name}.`, location);
  await loadFeed();
}

async function talkToNpc(choice) {
  if (npcBusy || !user || !character) return;
  const npc = npcs[currentNpc];
  npcBusy = true;
  text('#npc-status', `${npc.name.toUpperCase()} IS THINKING…`);
  $('#npc-choices').querySelectorAll('button').forEach((button) => { button.disabled = true; });
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const response = await fetch('/api/borgao-npc', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify({
        npcId: currentNpc,
        characterName: character.character_name,
        trait: character.trait,
        location: character.current_location,
        history: (character.npc_history?.[currentNpc] || []).slice(-10),
        choice,
      }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'That person is quiet right now.');
    if (typeof result.reply !== 'string' || !Array.isArray(result.choices)) throw new Error('The conversation came back unclear. Try again.');

    const histories = { ...(character.npc_history || {}) };
    const nextHistory = [...(histories[currentNpc] || []), { role: 'user', text: choice }, { role: 'assistant', text: result.reply }].slice(-12);
    histories[currentNpc] = nextHistory;
    const choiceSets = { ...(character.npc_choices || {}), [currentNpc]: result.choices.slice(0, 3) };
    const bonds = { ...(character.npc_bonds || {}) };
    bonds[currentNpc] = Math.max(0, Math.min(5, Number(bonds[currentNpc] || 0) + (Number(result.bondDelta) || 0)));
    const journal = [...(character.journal || []), `${new Date().toLocaleDateString()} — You spoke with ${npc.name}.`].slice(-30);
    const { data, error } = await supabase.from('character_state').update({ npc_history: histories, npc_choices: choiceSets, npc_bonds: bonds, journal }).eq('id', user.id).select('*').single();
    if (error) throw error;
    character = { ...character, ...data };
    renderNpc();
    renderJournal();
    text('#npc-status', result.bondDelta > 0 ? `${npc.name.toUpperCase()} SEEMS TO TRUST YOU A LITTLE MORE.` : 'THE CONVERSATION SETTLES INTO THE NIGHT.');
  } catch (error) {
    text('#npc-status', error.message || 'They are quiet right now. Try again in a little while.');
    $('#npc-choices').querySelectorAll('button').forEach((button) => { button.disabled = false; });
  } finally {
    npcBusy = false;
  }
}

function bindForms() {
  document.querySelectorAll('[data-auth-mode]').forEach((button) => button.addEventListener('click', () => setAuthMode(button.dataset.authMode)));
  $('#signin-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    setMessage($('#auth-message'), 'Finding your way back…');
    const { data, error } = await supabase.auth.signInWithPassword({ email: form.get('email').trim(), password: form.get('password') });
    button.disabled = false;
    if (error) return setMessage($('#auth-message'), error.message, 'error');
    setMessage($('#auth-message'), 'Opening Borgao…');
  });
  $('#signup-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    setMessage($('#auth-message'), 'Making a place for your character…');
    const { data, error } = await supabase.auth.signUp({
      email: form.get('email').trim(),
      password: form.get('password'),
      options: { data: { character_name: form.get('characterName').trim(), trait: form.get('trait') }, emailRedirectTo: window.location.origin },
    });
    button.disabled = false;
    if (error) return setMessage($('#auth-message'), error.message, 'error');
    if (data.session && data.user) setMessage($('#auth-message'), 'Opening Borgao…');
    else setMessage($('#auth-message'), 'Check your email to confirm the account, then come back and sign in.', 'success');
  });
  $('#signout-button').addEventListener('click', async () => {
    if (presenceChannel) await supabase.removeChannel(presenceChannel);
    if (feedChannel) await supabase.removeChannel(feedChannel);
    await supabase.auth.signOut();
    showSignedOut();
  });
  $('#edit-character').addEventListener('click', () => { $('#profile-editor').hidden = !$('#profile-editor').hidden; });
  $('#profile-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const { data, error } = await supabase.from('characters').update({ character_name: form.get('characterName').trim(), trait: form.get('trait'), updated_at: new Date().toISOString() }).eq('id', user.id).select('*').single();
    if (error) return setMessage($('#profile-message'), error.message, 'error');
    character = { ...character, ...data };
    renderCharacter();
    if (presenceChannel) await presenceChannel.track({ character_name: character.character_name, location: character.current_location });
    setMessage($('#profile-message'), 'Character saved.', 'success');
  });
  document.querySelectorAll('.map-place').forEach((button) => button.addEventListener('click', () => moveTo(button.dataset.location)));
  $('#contribute-button').addEventListener('click', contributeToEvent);
  document.querySelectorAll('.npc-card').forEach((button) => button.addEventListener('click', () => { currentNpc = button.dataset.npc; renderNpc(); text('#npc-status', `${npcs[currentNpc].name.toUpperCase()} IS HERE.`); }));
  $('#note-input').addEventListener('input', (event) => text('#note-count', `${event.target.value.length} / 200`));
  $('#note-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const field = $('#note-input');
    const body = field.value.trim();
    if (!body || !user || !character) return;
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    const { error } = await supabase.from('world_updates').insert({ author_id: user.id, location: character.current_location, kind: 'note', body });
    button.disabled = false;
    if (error) return setMessage($('#note-message'), error.message, 'error');
    field.value = '';
    text('#note-count', '0 / 200');
    setMessage($('#note-message'), 'Your note is out in the world.', 'success');
    await loadFeed();
  });
}

export async function initBorgao() {
  const authMessage = $('#auth-message');
  bindForms();
  try {
    const response = await fetch('/api/config', { cache: 'no-store' });
    const config = await response.json();
    if (!response.ok || !config.url || !config.anonKey) throw new Error(config.error || 'The shared world is not connected yet.');
    supabase = createClient(config.url, config.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) await loadWorld(session.user);
    supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        window.setTimeout(() => nextSession?.user ? loadWorld(nextSession.user) : showSignedOut(), 0);
      }
    });
  } catch (error) {
    setMessage(authMessage, `${error.message} Add the Supabase settings in Vercel, then redeploy.`, 'error');
    document.querySelectorAll('#auth-shell button,#auth-shell input,#auth-shell select').forEach((control) => { control.disabled = true; });
  }
}
