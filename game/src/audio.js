// audio.js — the sound of the session: a soft pad that quiets as the light goes.
//
// No audio files exist in Lullock. The pad is three sine voices on an open
// chord, breathed through a low-pass filter, all synthesised with WebAudio
// the first time the player touches the dial (browsers ask for a gesture).
// This file owns the voices and their slow fade; the session tells it how
// dark it has become and when a ring settles or a breath turns.

const CHORD = [196.0, 293.66, 392.0]; // G3, D4, G4 — an open, sleepy chord.
const PAD_LEVEL = 0.045;

let ctx = null;
let master = null;
let filter = null;
let voices = [];

// Start the pad. Safe to call on every touch: only the first call builds it.
export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 820;
  filter.Q.value = 0.4;
  master = ctx.createGain();
  master.gain.value = 0;
  filter.connect(master);
  master.connect(ctx.destination);
  voices = CHORD.map((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = i === 1 ? 'triangle' : 'sine';
    osc.frequency.value = freq;
    osc.detune.value = (i - 1) * 4;
    const g = ctx.createGain();
    g.gain.value = i === 1 ? 0.5 : 0.8;
    osc.connect(g);
    g.connect(filter);
    osc.start();
    return osc;
  });
  master.gain.setTargetAtTime(PAD_LEVEL, ctx.currentTime, 2.5);
}

// Sink the pad with the light: darker means lower, softer, slower-feeling.
export function setDim(progress) {
  if (!ctx) return;
  const t = ctx.currentTime;
  filter.frequency.setTargetAtTime(820 - 540 * progress, t, 1.5);
  master.gain.setTargetAtTime(PAD_LEVEL * (1 - progress * 0.62), t, 1.5);
}

// Let the pad breathe with the closing cue: level 0..1 swells and settles it.
export function setBreath(level) {
  if (!ctx) return;
  master.gain.setTargetAtTime(0.012 + level * 0.03, ctx.currentTime, 0.4);
}

// A ring clicking into its notch: one soft wooden tock, never a snap.
export function settleTock() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(540, t);
  osc.frequency.exponentialRampToValueAtTime(320, t + 0.16);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.07, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.25);
}

// The last sound of the session: the pad lets go entirely.
export function hush() {
  if (!ctx) return;
  master.gain.setTargetAtTime(0.0001, ctx.currentTime, 2.0);
  const stopAt = ctx.currentTime + 7;
  for (const osc of voices) {
    try { osc.stop(stopAt); } catch { /* already stopped */ }
  }
}
