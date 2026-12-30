const AudioContextClass = window.AudioContext || window.webkitAudioContext;
let context;
let master;
let playing = false;
let noiseSource;
let stateChange = 0;
const toggle = document.querySelector('#ambient-toggle');
const label = document.querySelector('#ambient-label');

function createSoundscape() {
  context = new AudioContextClass();
  master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);

  const pad = context.createBiquadFilter();
  pad.type = 'lowpass';
  pad.frequency.value = 360;
  pad.Q.value = .35;
  pad.connect(master);
  for (const [frequency, volume, detune] of [[55, .022, -2], [82.41, .012, 2]]) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    oscillator.detune.value = detune;
    gain.gain.value = volume;
    oscillator.connect(gain).connect(pad);
    oscillator.start();
  }

  const bufferLength = context.sampleRate * 3;
  const noiseBuffer = context.createBuffer(1, bufferLength, context.sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  let low = 0;
  for (let i = 0; i < bufferLength; i += 1) {
    const white = Math.random() * 2 - 1;
    low = low * .965 + white * .035;
    noiseData[i] = low * 2.4;
  }
  noiseSource = context.createBufferSource();
  noiseSource.buffer = noiseBuffer;
  noiseSource.loop = true;
  const rainFilter = context.createBiquadFilter();
  rainFilter.type = 'lowpass';
  rainFilter.frequency.value = 680;
  const rainGain = context.createGain();
  rainGain.gain.value = .115;
  noiseSource.connect(rainFilter).connect(rainGain).connect(master);
  noiseSource.start();
}

export async function toggleAudio() {
  if (!AudioContextClass || !toggle || !label) return false;
  if (!context) createSoundscape();
  await context.resume();
  const now = context.currentTime;
  if (!playing) {
    playing = true;
    stateChange += 1;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(.72, now + .9);
    toggle.classList.add('playing');
    toggle.setAttribute('aria-pressed', 'true');
    toggle.setAttribute('aria-label', 'Stop ambient soundscape');
    label.textContent = 'AMBIENCE ON';
  } else {
    playing = false;
    const current = ++stateChange;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0, now + .45);
    toggle.classList.remove('playing');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.setAttribute('aria-label', 'Start ambient soundscape');
    label.textContent = 'AMBIENCE OFF';
    window.setTimeout(() => { if (!playing && current === stateChange) context?.suspend(); }, 550);
  }
  return playing;
}

function pluck() {
  if (!playing || !context || context.state !== 'running') return;
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  const filter = context.createBiquadFilter();
  const scale = [392, 440, 523.25, 587.33, 659.25];
  oscillator.type = 'sine';
  oscillator.frequency.value = scale[Math.floor(Math.random() * scale.length)];
  filter.type = 'lowpass'; filter.frequency.value = 1700;
  const now = context.currentTime;
  envelope.gain.setValueAtTime(.0001, now);
  envelope.gain.exponentialRampToValueAtTime(.018, now + .015);
  envelope.gain.exponentialRampToValueAtTime(.0001, now + .38);
  oscillator.connect(filter).connect(envelope).connect(master);
  oscillator.start(now); oscillator.stop(now + .42);
  oscillator.addEventListener('ended', () => { oscillator.disconnect(); filter.disconnect(); envelope.disconnect(); }, { once: true });
}

export function initAudio() {
  if (!toggle || !label) return;
  if (!AudioContextClass) {
    label.textContent = 'AUDIO NOT SUPPORTED';
    toggle.disabled = true;
    return;
  }
  toggle.addEventListener('click', () => { toggleAudio().catch(() => { label.textContent = 'AUDIO UNAVAILABLE'; }); });
  let lastPluck = 0;
  document.addEventListener('pointerover', (event) => {
    if (!event.target.closest('a,button')) return;
    const now = performance.now();
    if (now - lastPluck > 170) { lastPluck = now; pluck(); }
  }, { passive: true });
  window.sbr67Audio = { toggle: toggleAudio, isPlaying: () => playing };
}
