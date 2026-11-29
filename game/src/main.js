// main.js — the session: one slow turning, one dimming, one goodbye.
//
// The whole game is a single sitting, in four movements:
//   turning   the player turns the rings while the light sinks (dimming.js)
//   closing   every ring has settled; the dial fades away over a few seconds
//   breathing the breathing cue runs its four slow breaths (breathing.js)
//   rest      a quiet "Sleep well" screen, with a whisper to begin again
// There is no score, no timer on show, and no way to fail: if the player
// simply sits with it, the night still comes down and the dial settles
// itself in the last of the light.

import { ensureAudio, hush, setBreath, setDim, settleTock } from './audio.js';
import {
  breathLabel,
  createBreathing,
  drawBreathing,
  updateBreathing,
} from './breathing.js';
import {
  beginDrag,
  createDial,
  dragTo,
  drawDial,
  endDrag,
  nudge,
  pointerAngle,
  ringAt,
  ringMarkerOffset,
  selectNext,
  updateDial,
} from './dial.js';
import { SESSION_MS, skyAt } from './dimming.js';

const canvas = document.getElementById('dial');
const ctx = canvas.getContext('2d');
const hintEl = document.getElementById('hint');
const breathEl = document.getElementById('breath-label');
const restEl = document.getElementById('rest');
const againEl = document.getElementById('begin-again');

const params = new URLSearchParams(window.location.search);
const stage = params.get('stage');

let dial;
let breath;
let mode = 'turning';
let startedAt = null; // the dimming clock starts at the first touch
let progress = 0;
let closingAt = 0;
let lastFrame = 0;

function reset() {
  dial = createDial(Math.min(canvas.width, canvas.height) * 0.92);
  breath = createBreathing();
  mode = 'turning';
  startedAt = null;
  progress = 0;
  restEl.classList.add('hidden');
  breathEl.textContent = '';
  hintEl.textContent = 'drag a ring to turn it — or use ← →, and ↑ ↓ to choose a ring';
  // Screenshot stages: composed stills of the session's own states, used by
  // the maker to take the entry's pictures. Ordinary play never passes here.
  if (stage === 'dim') {
    progress = 0.72;
    startedAt = performance.now() - SESSION_MS * 0.72;
    dial.rings[0].angle += 1.1;
    settleQuietly(dial.rings[2]);
    dial.selected = 0;
  } else if (stage === 'breathe') {
    progress = 1;
    mode = 'breathing';
    breath.phaseTime = 2.2; // caught mid breath-in, the circle near full
    hintEl.textContent = '';
  } else if (stage === 'rest') {
    progress = 1;
    mode = 'rest';
    restEl.classList.remove('hidden');
    hintEl.textContent = '';
  } else if (stage === 'start') {
    progress = 0.1;
    startedAt = performance.now() - SESSION_MS * 0.1;
  }
}

// Mark a ring settled without a sound (only the screenshot stages use this):
// its marker is first turned the short way round until it rests at the top.
function settleQuietly(ring) {
  const TAU = Math.PI * 2;
  let d = (-Math.PI / 2 - (ring.angle + ringMarkerOffset(ring))) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  ring.angle += d;
  ring.settled = true;
  ring.pulse = 0;
}

function firstTouch() {
  ensureAudio();
  if (startedAt === null) startedAt = performance.now();
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return [
    (event.clientX - rect.left) * (canvas.width / rect.width),
    (event.clientY - rect.top) * (canvas.height / rect.height),
  ];
}

canvas.addEventListener('pointerdown', (event) => {
  if (mode !== 'turning') return;
  firstTouch();
  const [x, y] = canvasPoint(event);
  const idx = ringAt(dial, canvas.width / 2, canvas.height / 2 + 12, x, y);
  if (idx >= 0 && beginDrag(dial, idx, pointerAngle(canvas.width / 2, canvas.height / 2 + 12, x, y))) {
    canvas.setPointerCapture(event.pointerId);
  }
});

canvas.addEventListener('pointermove', (event) => {
  if (!dial.drag) return;
  const [x, y] = canvasPoint(event);
  dragTo(dial, pointerAngle(canvas.width / 2, canvas.height / 2 + 12, x, y));
});

canvas.addEventListener('pointerup', () => endDrag());
canvas.addEventListener('pointercancel', () => endDrag());

window.addEventListener('keydown', (event) => {
  if (mode === 'rest' && (event.key === 'Enter' || event.key === ' ')) {
    reset();
    return;
  }
  if (mode !== 'turning') return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    firstTouch();
    nudge(dial, event.key === 'ArrowLeft' ? -0.045 : 0.045);
    event.preventDefault();
  } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    selectNext(dial, event.key === 'ArrowUp' ? -1 : 1);
    event.preventDefault();
  } else if (event.key === 'Tab') {
    selectNext(dial, event.shiftKey ? -1 : 1);
    event.preventDefault();
  }
});

againEl.addEventListener('click', () => reset());

function onRingSettled() {
  settleTock();
  if (dial.allSettled() && mode === 'turning') {
    mode = 'closing';
    closingAt = performance.now();
    hintEl.textContent = '';
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0);
  lastFrame = now;
  const w = canvas.width;
  const h = canvas.height;

  if (mode === 'turning') {
    if (startedAt !== null) {
      progress = Math.min(1, (now - startedAt) / SESSION_MS);
    }
    updateDial(dial, dt, progress, onRingSettled);
    setDim(progress);
    drawDial(ctx, w, h, dial, progress, now, 0);
  } else if (mode === 'closing') {
    const fade = Math.min(1, (now - closingAt) / 4500);
    progress = Math.min(1, progress + dt / 24); // the last of the light goes
    setDim(progress);
    drawDial(ctx, w, h, dial, progress, now, fade);
    if (fade >= 1) {
      mode = 'breathing';
      breath = createBreathing();
    }
  } else if (mode === 'breathing') {
    const phase = updateBreathing(breath, dt);
    // The pad follows the breath: fuller on the way in, emptying out.
    const lvl = phase.key === 'in' ? breath.phaseTime / phase.seconds : phase.key === 'hold' ? 1 : 1 - breath.phaseTime / phase.seconds;
    setBreath(Math.max(0, Math.min(1, lvl)));
    const sky = skyAt(1);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, sky.top);
    g.addColorStop(1, sky.low);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    drawBreathing(ctx, w, h, breath, sky);
    breathEl.textContent = breathLabel(breath);
    if (breath.finished) {
      mode = 'rest';
      breathEl.textContent = '';
      restEl.classList.remove('hidden');
      hush();
    }
  } else {
    // rest: hold the deep-night sky, perfectly still
    const sky = skyAt(1);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, sky.top);
    g.addColorStop(1, sky.low);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  requestAnimationFrame(frame);
}

reset();
requestAnimationFrame(frame);
