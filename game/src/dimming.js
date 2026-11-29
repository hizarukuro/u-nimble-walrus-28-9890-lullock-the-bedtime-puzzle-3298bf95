// dimming.js — the light of the session: one slow curve from dusk to deep night.
//
// Everything visual and audible in Lullock reads its brightness from a single
// number, the dimming progress (0 at dusk, 1 at deep night), so the sky, the
// dial, the fireflies and the pad all sink together and never jump. This file
// owns the palette keyframes and the easing; it knows nothing about the dial.

// The session's length: three unhurried minutes from first touch to full dark.
export const SESSION_MS = 180000;

// Palette keyframes, dusk first. Each stop is a full scene so the whole sky
// can be repainted by mixing two neighbouring stops.
const SKY_STOPS = [
  { at: 0.0, top: '#2e4470', low: '#7d6ea3', glow: '#e9b48f', star: 0.35 },
  { at: 0.45, top: '#1d2c50', low: '#4d4474', glow: '#b98a7d', star: 0.62 },
  { at: 0.75, top: '#101a38', low: '#2c2a52', glow: '#7d6480', star: 0.85 },
  { at: 1.0, top: '#050914', low: '#131a30', glow: '#46538a', star: 1.0 },
];

function hexToRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

// A gentle ease that spends longer at the bright and dark ends than between.
export function easeDim(t) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

// The colours of the scene at a dimming progress in [0, 1].
export function skyAt(progress) {
  const p = easeDim(progress);
  let i = 0;
  while (i < SKY_STOPS.length - 2 && p > SKY_STOPS[i + 1].at) i += 1;
  const a = SKY_STOPS[i];
  const b = SKY_STOPS[i + 1];
  const span = b.at - a.at || 1;
  const t = Math.min(1, Math.max(0, (p - a.at) / span));
  return {
    top: mixHex(a.top, b.top, t),
    low: mixHex(a.low, b.low, t),
    glow: mixHex(a.glow, b.glow, t),
    star: a.star + (b.star - a.star) * t,
    // How far every painted thing has sunk toward the night floor.
    sink: p,
  };
}

// Fireflies and lamplight fade the other way: bright early, embers late.
export function emberAt(progress) {
  return 1 - easeDim(progress) * 0.82;
}
