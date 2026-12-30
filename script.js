const audio = document.querySelector('#ambience');
const toggle = document.querySelector('#ambient-toggle');
const label = document.querySelector('#ambient-label');

if (audio && toggle && label) {
  audio.addEventListener('canplay', () => {
    toggle.disabled = false;
    toggle.setAttribute('aria-label', 'Play ambient music');
    label.textContent = 'PLAY AMBIENCE';
  }, { once: true });

  toggle.addEventListener('click', async () => {
    if (audio.paused) {
      try {
        await audio.play();
        toggle.classList.add('playing');
        toggle.setAttribute('aria-label', 'Pause ambient music');
        label.textContent = 'PAUSE AMBIENCE';
      } catch {
        label.textContent = 'AUDIO UNAVAILABLE';
      }
    } else {
      audio.pause();
      toggle.classList.remove('playing');
      toggle.setAttribute('aria-label', 'Play ambient music');
      label.textContent = 'PLAY AMBIENCE';
    }
  });
}
