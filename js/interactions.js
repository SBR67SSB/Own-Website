import { spawnPetals } from './atmosphere.js';

function showToast(message) {
  const toast = document.querySelector('#toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('visible');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => toast.classList.remove('visible'), 1500);
}

function initClock() {
  const clock = document.querySelector('#local-clock');
  if (!clock) return;
  const formatter = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const update = () => { clock.textContent = `${formatter.format(new Date())} IST`; };
  update();
  window.setInterval(update, 1000);
}

function initEmailCopy() {
  document.querySelectorAll('.email-copy').forEach((link) => {
    link.addEventListener('click', async (event) => {
      event.preventDefault();
      try {
        await navigator.clipboard.writeText('sbr67ssb@gmail.com');
        showToast('COPIED');
      } catch {
        showToast('COPY BLOCKED · OPENING EMAIL');
        window.location.href = link.href;
      }
    });
  });
}

function terminalMarkup() {
  const panel = document.createElement('section');
  panel.className = 'terminal-panel';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'terminal-title');
  panel.innerHTML = '<div class="terminal-top"><span id="terminal-title">LIFE IN BORGAO / CONSOLE</span><button type="button" class="terminal-close" aria-label="Close console">×</button></div><div class="terminal-output" id="terminal-output" role="log" aria-live="polite">type <b>help</b> to see what is here.</div><form class="terminal-form"><label for="terminal-input">~</label><input id="terminal-input" autocomplete="off" spellcheck="false" aria-label="Console command"><button type="submit" aria-label="Run command">↵</button></form>';
  document.body.append(panel);
  return panel;
}

function initTerminal() {
  const panel = terminalMarkup();
  const input = panel.querySelector('#terminal-input');
  const output = panel.querySelector('#terminal-output');
  let returnFocus = null;
  const addLine = (text) => { const line = document.createElement('p'); line.textContent = text; output.append(line); output.scrollTop = output.scrollHeight; };
  const close = () => { panel.hidden = true; returnFocus?.focus(); };
  const open = () => { returnFocus = document.activeElement; panel.hidden = false; input.focus(); };

  panel.querySelector('.terminal-close').addEventListener('click', close);
  panel.addEventListener('click', (event) => { if (event.target === panel) close(); });
  panel.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const focusable = [...panel.querySelectorAll('button:not(:disabled),input:not(:disabled)')];
    const first = focusable[0]; const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  document.addEventListener('keydown', (event) => {
    const isTilde = event.key === '~' || (event.code === 'Backquote' && event.shiftKey);
    if (isTilde && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) { event.preventDefault(); panel.hidden ? open() : close(); }
    else if (event.key === 'Escape' && !panel.hidden) close();
  });
  panel.querySelector('.terminal-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const command = input.value.trim().toLowerCase();
    input.value = '';
    if (!command) return;
    addLine(`~ ${command}`);
    switch (command) {
      case 'help': addLine('help · whoami · theme · audio · petals · crt · clear · exit'); break;
      case 'whoami': addLine('a traveller in Borgao'); break;
      case 'theme': addLine(`${window.sbr67Theme?.current().label || '月夜 • SAKURA'} / ${document.documentElement.dataset.theme} mode`); break;
      case 'audio': if (window.sbr67Audio) { await window.sbr67Audio.toggle(); addLine(window.sbr67Audio.isPlaying() ? 'ambient on' : 'ambient off'); } else addLine('audio is on the home page'); break;
      case 'petals': spawnPetals(window.innerWidth / 2, window.innerHeight * .45, 18); addLine('a small shower'); break;
      case 'crt': document.body.classList.toggle('crt-mode'); addLine(`crt ${document.body.classList.contains('crt-mode') ? 'on' : 'off'}`); break;
      case 'clear': output.replaceChildren(); break;
      case 'exit': close(); break;
      default: addLine('unknown command · try help');
    }
  });
}

function initCursor() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dot = document.createElement('span'); dot.className = 'cursor-dot'; dot.setAttribute('aria-hidden', 'true');
  const ring = document.createElement('span'); ring.className = 'cursor-ring'; ring.setAttribute('aria-hidden', 'true');
  document.body.append(dot, ring);
  let targetX = -30; let targetY = -30; let ringX = targetX; let ringY = targetY; let raf = 0;
  const draw = () => { ringX += (targetX - ringX) * .18; ringY += (targetY - ringY) * .18; dot.style.transform = `translate3d(${targetX}px,${targetY}px,0)`; ring.style.transform = `translate3d(${ringX}px,${ringY}px,0)`; if (Math.abs(targetX-ringX) > .4 || Math.abs(targetY-ringY) > .4) raf = requestAnimationFrame(draw); else raf = 0; };
  document.addEventListener('pointermove', (event) => { targetX = event.clientX; targetY = event.clientY; if (!raf) raf = requestAnimationFrame(draw); }, { passive: true });
  document.addEventListener('pointerover', (event) => ring.classList.toggle('cursor-large', Boolean(event.target.closest('a,button,input'))), { passive: true });
}

export function initInteractions() {
  initClock();
  initEmailCopy();
  initTerminal();
  initCursor();
}
