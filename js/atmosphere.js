const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const synodicMonth = 29.530588853;
const newMoonEpoch = Date.parse('2000-01-06T18:14:00Z');
const phaseNames = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];

function moonPhase() {
  const phase = ((Date.now() - newMoonEpoch) / 86400000 / synodicMonth % 1 + 1) % 1;
  const illumination = (1 - Math.cos(phase * Math.PI * 2)) / 2;
  const phaseIndex = Math.round(phase * 8) % 8;
  return { phase, illumination, name: phaseNames[phaseIndex] };
}

function initMoon() {
  const moon = document.querySelector('#moon');
  const shadow = moon?.querySelector('.moon-shadow');
  if (!moon || !shadow) return;
  const { phase, illumination, name } = moonPhase();
  const diameter = moon.getBoundingClientRect().width;
  const offset = phase <= .5 ? -2 * phase * diameter : 2 * (1 - phase) * diameter;
  shadow.style.transform = `translateX(${offset}px)`;
  moon.setAttribute('aria-label', `Moon phase: ${name}, ${Math.round(illumination * 100)} percent illuminated. Click five times for a retro surprise.`);
  moon.title = `${name} · ${Math.round(illumination * 100)}% illuminated`;
}

function makePetals(field, amount = 18) {
  field.replaceChildren();
  for (let i = 0; i < amount; i += 1) {
    const petal = document.createElement('i');
    petal.className = 'sakura-petal';
    petal.style.setProperty('--x', `${Math.random() * 100}%`);
    petal.style.setProperty('--drift', `${Math.random() * 140 - 70}px`);
    petal.style.setProperty('--duration', `${14 + Math.random() * 16}s`);
    petal.style.setProperty('--delay', `${-Math.random() * 28}s`);
    petal.style.setProperty('--scale', `${.62 + Math.random() * .65}`);
    petal.style.setProperty('--spin', `${Math.random() * 420 - 210}deg`);
    field.append(petal);
  }
}

function makeRain(field) {
  field.replaceChildren();
  for (let i = 0; i < 24; i += 1) {
    const drop = document.createElement('i');
    drop.className = 'rain-streak';
    drop.style.setProperty('--x', `${Math.random() * 105}%`);
    drop.style.setProperty('--delay', `${-Math.random() * 2.2}s`);
    drop.style.setProperty('--duration', `${1.35 + Math.random() * 1.6}s`);
    drop.style.setProperty('--length', `${22 + Math.random() * 42}px`);
    field.append(drop);
  }
}

function configureFields(sceneId) {
  document.querySelectorAll('.sakura-field').forEach((field) => {
    if (sceneId === 'rain' && !reducedMotion.matches) makeRain(field);
    else if (!reducedMotion.matches) makePetals(field);
    else field.replaceChildren();
  });
}

function initStarfield() {
  document.querySelectorAll('.starfield').forEach((canvas) => {
    const region = canvas.parentElement;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!region || !ctx) return;
    let width = 0; let height = 0; let frame = 0; let pointer = null;
    const stars = [];
    const palette = { sakura: '232,225,235', rain: '190,218,232', dusk: '250,209,164' };

    function resize() {
      const rect = region.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = rect.width; height = rect.height;
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`; canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars.length = 0;
      const count = Math.max(20, Math.min(44, Math.round(width / 22)));
      for (let i = 0; i < count; i += 1) stars.push({ x: Math.random() * width, y: Math.random() * height, r: .45 + Math.random() * .9, phase: Math.random() * Math.PI * 2, speed: .35 + Math.random() * .7 });
      draw(performance.now(), true);
    }

    function draw(time, staticFrame = false) {
      ctx.clearRect(0, 0, width, height);
      const tint = palette[document.documentElement.dataset.scene] || palette.sakura;
      for (const star of stars) {
        const twinkle = staticFrame || reducedMotion.matches ? .45 : .26 + (Math.sin(time * .001 * star.speed + star.phase) + 1) * .29;
        ctx.beginPath(); ctx.fillStyle = `rgba(${tint},${twinkle})`; ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2); ctx.fill();
      }
      if (pointer && finePointer.matches && !reducedMotion.matches) {
        const near = stars.filter((star) => Math.hypot(star.x - pointer.x, star.y - pointer.y) < 128);
        ctx.lineWidth = .7;
        for (const star of near) {
          const distance = Math.hypot(star.x - pointer.x, star.y - pointer.y);
          ctx.strokeStyle = `rgba(${tint},${Math.max(0, .1 * (1 - distance / 128))})`;
          ctx.beginPath(); ctx.moveTo(star.x, star.y); ctx.lineTo(pointer.x, pointer.y); ctx.stroke();
        }
        for (let i = 0; i < near.length; i += 1) for (let j = i + 1; j < near.length; j += 1) {
          const distance = Math.hypot(near[i].x - near[j].x, near[i].y - near[j].y);
          if (distance < 90) { ctx.strokeStyle = `rgba(${tint},${Math.max(0, .08 * (1 - distance / 90))})`; ctx.beginPath(); ctx.moveTo(near[i].x, near[i].y); ctx.lineTo(near[j].x, near[j].y); ctx.stroke(); }
        }
      }
      if (!staticFrame && !reducedMotion.matches && !document.hidden) frame = requestAnimationFrame((now) => draw(now));
    }

    region.addEventListener('pointermove', (event) => { const rect = region.getBoundingClientRect(); pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top }; }, { passive: true });
    region.addEventListener('pointerleave', () => { pointer = null; });
    document.addEventListener('visibilitychange', () => { cancelAnimationFrame(frame); if (!document.hidden && !reducedMotion.matches) frame = requestAnimationFrame((now) => draw(now)); });
    reducedMotion.addEventListener?.('change', resize);
    window.addEventListener('resize', resize, { passive: true });
    resize();
  });
}

function initParallax() {
  const hero = document.querySelector('.hero');
  const moon = document.querySelector('.moon');
  const title = document.querySelector('.hero-mark');
  if (!hero || !moon || !title || !finePointer.matches || reducedMotion.matches) return;
  let targetX = 0; let targetY = 0; let x = 0; let y = 0; let raf = 0;
  function update() {
    x += (targetX - x) * .075;
    y += (targetY - y) * .075;
    moon.style.setProperty('--parallax-x', `${x * -1}px`);
    moon.style.setProperty('--parallax-y', `${y * -1}px`);
    title.style.setProperty('--parallax-x', `${x}px`);
    title.style.setProperty('--parallax-y', `${y}px`);
    if (Math.abs(targetX - x) > .1 || Math.abs(targetY - y) > .1) raf = requestAnimationFrame(update);
    else raf = 0;
  }
  hero.addEventListener('pointermove', (event) => {
    const rect = hero.getBoundingClientRect();
    targetX = ((event.clientX - rect.left) / rect.width - .5) * 11;
    targetY = ((event.clientY - rect.top) / rect.height - .5) * 8;
    if (!raf) raf = requestAnimationFrame(update);
  }, { passive: true });
  hero.addEventListener('pointerleave', () => { targetX = 0; targetY = 0; if (!raf) raf = requestAnimationFrame(update); });
}

export function spawnPetals(x = window.innerWidth / 2, y = window.innerHeight / 2, amount = 9) {
  if (reducedMotion.matches) return;
  for (let i = 0; i < Math.min(amount, 28); i += 1) {
    const petal = document.createElement('i');
    const angle = Math.random() * Math.PI * 2;
    const distance = 38 + Math.random() * 115;
    petal.className = 'burst-petal';
    petal.style.left = `${x}px`;
    petal.style.top = `${y}px`;
    petal.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
    petal.style.setProperty('--dy', `${Math.sin(angle) * distance - 42}px`);
    petal.style.setProperty('--spin', `${Math.random() * 480 - 240}deg`);
    document.body.append(petal);
    petal.addEventListener('animationend', () => petal.remove(), { once: true });
  }
}

function initBackgroundPetals() {
  document.addEventListener('click', (event) => {
    if (event.target.closest('a,button,input,textarea,select,form,.guestbook,.link-list,.scrapbook-grid,.terminal-panel')) return;
    if (event.target.closest('.hero,.page-banner,body')) spawnPetals(event.clientX, event.clientY, 8);
  });
}

function initMoonEgg() {
  const moon = document.querySelector('#moon');
  if (!moon) return;
  let clicks = 0; let resetTimer;
  moon.addEventListener('click', () => {
    clicks += 1;
    window.clearTimeout(resetTimer);
    resetTimer = window.setTimeout(() => { clicks = 0; }, 4500);
    if (clicks >= 5) {
      clicks = 0;
      document.body.classList.toggle('crt-mode');
      document.body.classList.toggle('petal-storm');
      spawnPetals(window.innerWidth / 2, window.innerHeight * .38, 28);
    }
  });
}

export function initAtmosphere() {
  initMoon();
  window.addEventListener('resize', initMoon, { passive: true });
  initStarfield();
  initParallax();
  initBackgroundPetals();
  initMoonEgg();
  configureFields(document.documentElement.dataset.scene || 'sakura');
  window.addEventListener('sbr67:scenechange', (event) => configureFields(event.detail.id));
  reducedMotion.addEventListener?.('change', () => configureFields(document.documentElement.dataset.scene || 'sakura'));
  window.sbr67Atmosphere = { spawnPetals };
}
