const memorySymbols = ['月', '✿', '雨', '✧'];

function initSakuraCatch() {
  const field = document.querySelector('#catch-field');
  const target = document.querySelector('#catch-target');
  const start = document.querySelector('#catch-start');
  const scoreText = document.querySelector('#catch-score');
  const timeText = document.querySelector('#catch-time');
  const message = document.querySelector('#catch-message');
  if (!field || !target || !start || !scoreText || !timeText || !message) return;

  let score = 0; let seconds = 20; let timer; let mover; let active = false;
  const placePetal = () => {
    const maxX = Math.max(14, field.clientWidth - target.offsetWidth - 14);
    const maxY = Math.max(48, field.clientHeight - target.offsetHeight - 18);
    target.style.left = `${14 + Math.random() * Math.max(0, maxX - 14)}px`;
    target.style.top = `${43 + Math.random() * Math.max(0, maxY - 43)}px`;
  };
  const finish = () => {
    active = false; clearInterval(timer); clearInterval(mover); target.hidden = true;
    start.disabled = false; start.textContent = 'Play again ↻';
    message.textContent = `The night is over · ${score} ${score === 1 ? 'petal' : 'petals'} caught.`;
  };
  start.addEventListener('click', () => {
    if (active) return;
    active = true; score = 0; seconds = 20;
    scoreText.textContent = '00'; timeText.textContent = '20';
    message.textContent = 'Catch the petal.'; target.hidden = false; start.disabled = true; start.textContent = 'Round in progress';
    placePetal(); clearInterval(timer); clearInterval(mover);
    mover = setInterval(placePetal, 1050);
    timer = setInterval(() => { seconds -= 1; timeText.textContent = String(seconds).padStart(2, '0'); if (seconds <= 0) finish(); }, 1000);
  });
  target.addEventListener('click', () => {
    if (!active) return;
    score += 1; scoreText.textContent = String(score).padStart(2, '0');
    placePetal();
  });
}

function initMoonMatch() {
  const grid = document.querySelector('#memory-grid');
  const movesText = document.querySelector('#memory-moves');
  const message = document.querySelector('#memory-message');
  const reset = document.querySelector('#memory-reset');
  const bestText = document.querySelector('#memory-best');
  if (!grid || !movesText || !message || !reset || !bestText) return;

  let first = null; let second = null; let moves = 0; let locked = false; let matched = 0; let mismatchTimer;
  const bestKey = 'sbr67-moon-match-best';
  function readBest() { try { return Number(localStorage.getItem(bestKey)) || 0; } catch { return 0; } }
  function setBestText() { const best = readBest(); bestText.textContent = best ? `BEST ${String(best).padStart(2, '0')}` : 'BEST —'; }
  function resetGame() {
    clearTimeout(mismatchTimer); first = null; second = null; moves = 0; matched = 0; locked = false;
    movesText.textContent = '00'; message.textContent = 'Choose a card to begin.'; grid.replaceChildren(); setBestText();
    const deck = [...memorySymbols, ...memorySymbols].map((symbol, index) => ({ symbol, key: `${symbol}-${index}` })).sort(() => Math.random() - .5);
    for (const card of deck) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'memory-tile'; button.dataset.symbol = card.symbol;
      button.setAttribute('aria-label', 'Face down card'); button.setAttribute('aria-pressed', 'false'); button.textContent = '·';
      button.addEventListener('click', () => flip(button));
      grid.append(button);
    }
  }
  function flip(button) {
    if (locked || button.classList.contains('revealed') || button.classList.contains('matched')) return;
    button.classList.add('revealed'); button.setAttribute('aria-pressed', 'true'); button.textContent = button.dataset.symbol; button.setAttribute('aria-label', `Revealed ${button.dataset.symbol}`);
    if (!first) { first = button; message.textContent = 'Find its pair.'; return; }
    second = button; moves += 1; movesText.textContent = String(moves).padStart(2, '0');
    if (first.dataset.symbol === second.dataset.symbol) {
      first.classList.add('matched'); second.classList.add('matched');
      first.setAttribute('aria-label', `Matched ${first.dataset.symbol}`); second.setAttribute('aria-label', `Matched ${second.dataset.symbol}`);
      first = null; second = null; matched += 2; message.textContent = matched === 8 ? `All pairs found · ${moves} moves.` : 'A pair found.';
      if (matched === 8) {
        try { const best = readBest(); if (!best || moves < best) localStorage.setItem(bestKey, String(moves)); } catch {}
        setBestText();
      }
      return;
    }
    locked = true; message.textContent = 'Not a pair · try again.';
    mismatchTimer = setTimeout(() => {
      for (const tile of [first, second]) { tile.classList.remove('revealed'); tile.textContent = '·'; tile.setAttribute('aria-label', 'Face down card'); tile.setAttribute('aria-pressed', 'false'); }
      first = null; second = null; locked = false;
    }, 760);
  }
  reset.addEventListener('click', resetGame);
  resetGame();
}

export function initGames() {
  initSakuraCatch();
  initMoonMatch();
}
