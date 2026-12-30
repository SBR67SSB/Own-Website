const scenes = [
  { id: 'sakura', label: '月夜 • SAKURA' },
  { id: 'rain', label: '雨夜 • RAIN' },
  { id: 'dusk', label: '夕暮 • DUSK' },
];

export function initTheme() {
  const root = document.documentElement;
  const themeButton = document.querySelector('#theme-toggle');
  const sceneButton = document.querySelector('#scene-switch');
  const sceneLabel = document.querySelector('#scene-name');

  function setTheme(theme) {
    root.dataset.theme = theme;
    if (!themeButton) return;
    const light = theme === 'light';
    themeButton.setAttribute('aria-label', `Switch to ${light ? 'dark' : 'light'} mode`);
    themeButton.setAttribute('aria-pressed', String(light));
    themeButton.querySelector('.theme-icon').textContent = light ? '☼' : '☾';
    themeButton.querySelector('.theme-label').textContent = light ? 'Light' : 'Dark';
  }

  function setScene(sceneId) {
    const scene = scenes.find((item) => item.id === sceneId) || scenes[0];
    root.dataset.scene = scene.id;
    if (sceneLabel) sceneLabel.textContent = scene.label;
    if (sceneButton) sceneButton.setAttribute('aria-label', `Current scene: ${scene.label}. Change scene`);
    try { localStorage.setItem('sbr67-scene', scene.id); } catch {}
    window.dispatchEvent(new CustomEvent('sbr67:scenechange', { detail: scene }));
    return scene;
  }

  setTheme(root.dataset.theme || 'dark');
  setScene(root.dataset.scene || 'sakura');

  themeButton?.addEventListener('click', () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    try { localStorage.setItem('sbr67-theme', next); } catch {}
    setTheme(next);
  });

  sceneButton?.addEventListener('click', () => {
    const index = scenes.findIndex((scene) => scene.id === root.dataset.scene);
    setScene(scenes[(index + 1) % scenes.length].id);
  });

  window.sbr67Theme = {
    current: () => scenes.find((scene) => scene.id === root.dataset.scene) || scenes[0],
    cycle: () => {
      const index = scenes.findIndex((scene) => scene.id === root.dataset.scene);
      return setScene(scenes[(index + 1) % scenes.length].id);
    },
  };
}
