for (const sakuraField of document.querySelectorAll('.sakura-field')) {
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (let i = 0; i < 18; i++) {
      const petal = document.createElement('i');
      petal.className = 'sakura-petal';
      petal.style.setProperty('--x', `${Math.random() * 100}%`);
      petal.style.setProperty('--drift', `${Math.random() * 180 - 90}px`);
      petal.style.setProperty('--duration', `${12 + Math.random() * 14}s`);
      petal.style.setProperty('--delay', `${-Math.random() * 24}s`);
      petal.style.setProperty('--scale', `${0.65 + Math.random() * 0.75}`);
      petal.style.setProperty('--spin', `${Math.random() * 500 - 250}deg`);
      sakuraField.append(petal);
    }
  }
}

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
