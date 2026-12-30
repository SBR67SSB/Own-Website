import { loadStoryWorld, saveStoryWorld } from './interactive-story.js';

const destinationPages = {
  'last-light': 'last-light.html',
  'lantern-room': 'lantern-room.html',
};

export function initLiveStory() {
  const story = document.querySelector('.story-reader[data-story-id]');
  const panel = document.querySelector('[data-live-story]');
  if (!story || !panel) return;

  const storyId = story.dataset.storyId;
  const title = story.querySelector('.story-header h1')?.textContent.trim() || 'A story';
  const premise = story.querySelector('.story-deck')?.textContent.trim() || '';
  const status = panel.querySelector('[data-live-status]');
  const start = panel.querySelector('[data-live-start]');
  const sceneWrap = panel.querySelector('[data-live-scene]');
  const sceneText = panel.querySelector('[data-live-text]');
  const choicesWrap = panel.querySelector('[data-live-choices]');
  const reset = panel.querySelector('[data-live-reset]');

  function getState() {
    return loadStoryWorld().live[storyId] || { history: [], current: null };
  }

  function saveState(state) {
    const world = loadStoryWorld();
    world.live[storyId] = state;
    saveStoryWorld(world);
  }

  function currentStaticScene() {
    const active = [...story.querySelectorAll('[data-story-node]')].find((node) => !node.hidden);
    return active?.querySelector('p')?.textContent.trim() || premise;
  }

  function setBusy(busy) {
    start.disabled = busy;
    choicesWrap.querySelectorAll('button').forEach((button) => { button.disabled = busy; });
    panel.classList.toggle('is-loading', busy);
  }

  function render() {
    const state = getState();
    if (!state.current) {
      sceneWrap.hidden = true;
      start.hidden = false;
      start.textContent = 'Begin a live continuation';
      status.textContent = 'A new branch, written as you choose. Your thread stays in this browser.';
      choicesWrap.replaceChildren();
      return;
    }
    sceneWrap.hidden = false;
    start.hidden = false;
    start.textContent = 'Continue from the current scene';
    status.textContent = 'LIVE THREAD · saved in this browser';
    sceneText.textContent = state.current.scene;
    choicesWrap.replaceChildren();
    state.current.choices.forEach((choice) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'story-choice live-choice';
      const label = document.createElement('span');
      label.textContent = choice.label;
      const arrow = document.createElement('span');
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';
      const action = document.createElement('small');
      action.textContent = choice.action;
      button.append(label, arrow, action);
      button.addEventListener('click', () => choose(choice));
      choicesWrap.append(button);
    });
  }

  async function requestTurn(choiceText, sceneOverride) {
    const state = getState();
    const currentScene = sceneOverride || state.current?.scene || currentStaticScene();
    status.textContent = 'LISTENING TO THE STORY…';
    setBusy(true);
    try {
      const response = await fetch('/api/continue-story', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          storyId,
          title,
          premise,
          currentScene,
          choice: choiceText,
          history: state.history.slice(-8),
          flags: loadStoryWorld().flags,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'The story could not continue.');
      if (state.current) state.history.push({ scene: state.current.scene, choice: choiceText });
      state.history = state.history.slice(-8);
      state.current = result;
      saveState(state);
      render();
      panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (error) {
      status.textContent = error.message || 'The story paused. Try again.';
    } finally {
      setBusy(false);
    }
  }

  function choose(choice) {
    const world = loadStoryWorld();
    choice.setFlags.forEach(({ key, value }) => { world.flags[key] = value; });
    choice.clearFlags.forEach((key) => { delete world.flags[key]; });
    saveStoryWorld(world);
    if (choice.destination !== 'stay') {
      const page = destinationPages[choice.destination];
      if (page) window.location.href = page;
      return;
    }
    requestTurn(`${choice.label}: ${choice.action}`, getState().current?.scene || currentStaticScene());
  }

  start.addEventListener('click', () => {
    const state = getState();
    const opening = state.current ? state.current.scene : currentStaticScene();
    requestTurn(state.current ? 'Continue from this moment.' : 'Continue from this moment.', opening);
  });
  reset.addEventListener('click', () => {
    const world = loadStoryWorld();
    delete world.live[storyId];
    saveStoryWorld(world);
    render();
  });
  window.addEventListener('storyworld:reset', render);
  render();
}
