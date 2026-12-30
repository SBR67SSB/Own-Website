const storageKey = 'sbr67-interactive-story-v1';

function loadWorld() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || '{}');
    return { flags: value.flags && typeof value.flags === 'object' ? value.flags : {}, progress: value.progress && typeof value.progress === 'object' ? value.progress : {} };
  } catch { return { flags: {}, progress: {} }; }
}
function saveWorld(world) {
  try { localStorage.setItem(storageKey, JSON.stringify(world)); return true; } catch { return false; }
}
function parsePairs(value = '') {
  return value.split(';').map((pair) => pair.trim()).filter(Boolean).map((pair) => {
    const index = pair.indexOf('=');
    return index < 0 ? [pair, true] : [pair.slice(0, index).trim(), pair.slice(index + 1).trim()];
  });
}
function canChoose(choice, flags) {
  return parsePairs(choice.dataset.requires).every(([key, value]) => String(flags[key]) === String(value));
}

export function initInteractiveStory() {
  const story = document.querySelector('.story-reader');
  if (!story) return;
  const storyId = story.dataset.storyId;
  const startNode = story.dataset.startNode;
  const nodes = [...story.querySelectorAll('[data-story-node]')];
  const progress = document.querySelector('#story-progress');
  let world = loadWorld();
  let currentNode = nodes.some((node) => node.dataset.storyNode === world.progress[storyId]) ? world.progress[storyId] : startNode;

  function save() {
    world.progress[storyId] = currentNode;
    const ok = saveWorld(world);
    if (progress) progress.textContent = ok ? 'Choices saved in this browser · they may open paths in other stories.' : 'Progress could not be saved in this browser.';
  }
  function updateLocks() {
    story.querySelectorAll('[data-choice][data-requires]').forEach((choice) => {
      const available = canChoose(choice, world.flags);
      choice.classList.toggle('is-locked', !available);
      if (choice instanceof HTMLButtonElement) choice.disabled = !available;
      else {
        choice.setAttribute('aria-disabled', String(!available));
        if (!available) choice.tabIndex = -1;
        else choice.removeAttribute('tabindex');
      }
    });
  }
  function render(nodeId, moveFocus = false) {
    const target = nodes.find((node) => node.dataset.storyNode === nodeId) || nodes.find((node) => node.dataset.storyNode === startNode);
    if (!target) return;
    currentNode = target.dataset.storyNode;
    for (const node of nodes) node.hidden = node !== target;
    save(); updateLocks();
    if (moveFocus) target.focus({ preventScroll: false });
  }
  function applyChoice(choice) {
    for (const [key, value] of parsePairs(choice.dataset.set)) world.flags[key] = value;
    for (const [key] of parsePairs(choice.dataset.clear)) delete world.flags[key];
    saveWorld(world);
  }

  story.querySelectorAll('[data-choice]').forEach((choice) => {
    choice.addEventListener('click', (event) => {
      if (!canChoose(choice, world.flags)) { event.preventDefault(); return; }
      applyChoice(choice);
      if (choice.dataset.next) {
        event.preventDefault();
        render(choice.dataset.next, true);
      }
    });
  });
  story.querySelector('[data-story-reset]')?.addEventListener('click', () => {
    if (!window.confirm('Reset saved choices for every story on this device?')) return;
    world = { flags: {}, progress: {} };
    saveWorld(world);
    render(startNode, true);
  });

  render(currentNode);
}
