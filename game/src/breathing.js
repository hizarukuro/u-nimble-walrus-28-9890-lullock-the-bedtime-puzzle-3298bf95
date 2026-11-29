// breathing.js — the closing cue: a few slow breaths, then rest.
//
// When the dial has settled and the light is gone, one soft circle remains.
// It swells for a slow breath in, rests a moment, and empties for a slow
// breath out — four breaths in all, each announced in plain words. This file
// owns the rhythm and the words; the session only asks it where the breath
// stands and paints the circle it describes.

const PHASES = [
  { key: 'in', label: 'breathe in…', seconds: 4 },
  { key: 'hold', label: 'hold…', seconds: 2 },
  { key: 'out', label: 'breathe out…', seconds: 4 },
];
export const BREATHS_TOTAL = 4;

export function createBreathing() {
  return {
    phaseIndex: 0,
    phaseTime: 0,
    breathsDone: 0,
    finished: false,
  };
}

// Advance the breath. Returns the current phase so the session can follow
// the sound with it.
export function updateBreathing(breath, dt) {
  if (breath.finished) return PHASES[2];
  breath.phaseTime += dt;
  const phase = PHASES[breath.phaseIndex];
  if (breath.phaseTime >= phase.seconds) {
    breath.phaseTime = 0;
    breath.phaseIndex += 1;
    if (breath.phaseIndex >= PHASES.length) {
      breath.phaseIndex = 0;
      breath.breathsDone += 1;
      if (breath.breathsDone >= BREATHS_TOTAL) breath.finished = true;
    }
  }
  return PHASES[breath.phaseIndex];
}

// Where the circle stands, 0 (resting small) to 1 (full of breath), eased
// so the swell itself feels like breathing rather than machinery.
export function breathLevel(breath) {
  const phase = PHASES[breath.phaseIndex];
  const t = Math.min(1, breath.phaseTime / phase.seconds);
  const ease = t * t * (3 - 2 * t);
  if (phase.key === 'in') return ease;
  if (phase.key === 'hold') return 1;
  return 1 - ease;
}

export function breathLabel(breath) {
  if (breath.finished) return '';
  return PHASES[breath.phaseIndex].label;
}

// Paint the breathing circle and its halo on an otherwise dark screen.
export function drawBreathing(ctx, w, h, breath, sky) {
  const level = breathLevel(breath);
  const cx = w / 2;
  const cy = h / 2;
  const base = Math.min(w, h) * 0.13;
  const r = base * (0.72 + level * 0.5);
  const halo = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 2.6);
  halo.addColorStop(0, 'rgba(196, 205, 245, 0.20)');
  halo.addColorStop(1, 'rgba(196, 205, 245, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.shadowColor = 'rgba(220, 226, 250, 0.65)';
  ctx.shadowBlur = 30;
  const g = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
  g.addColorStop(0, '#eef0fa');
  g.addColorStop(1, '#9aa5cc');
  ctx.globalAlpha = 0.92;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  void sky;
}
