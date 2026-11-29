// dial.js — the moon dial itself: three painted rings that turn, ease and settle.
//
// Each ring carries its own painting (stars, moon phases, a soft tide) and one
// bright marker. The puzzle is only this: turn every ring until its marker
// rests at the top of the dial, where a small notch waits. Near the notch a
// ring eases the last of the way in by itself and settles with a soft pulse —
// there is no way to lose, and nothing here can be hurried.

import { emberAt, skyAt } from './dimming.js';

const TAU = Math.PI * 2;
const TOP = -Math.PI / 2; // where every marker wants to rest

// Fixed star field for the sky behind the dial (seeded, so it never shimmers).
const SKY_STARS = Array.from({ length: 90 }, (_, i) => ({
  x: ((i * 613) % 997) / 997,
  y: ((i * 389) % 613) / 613,
  r: 0.6 + ((i * 37) % 10) / 9,
  tw: (i % 7) / 7,
}));

// One ring of the dial. `paint` says what is drawn on it; `marker` is the
// angle of its bright marker in the ring's own turning frame.
function makeRing(radius, width, notches, startAngle, paint) {
  return {
    radius,
    width,
    notches,
    angle: startAngle,
    target: TOP,
    settled: false,
    pulse: 0, // 1 the moment it settles, easing back to 0
    paint,
  };
}

export function createDial(size) {
  const rings = [
    makeRing(size * 0.435, size * 0.105, 12, 2.35, 'stars'),
    makeRing(size * 0.315, size * 0.095, 8, -1.5, 'phases'),
    makeRing(size * 0.205, size * 0.08, 6, 3.6, 'tide'),
  ];
  const fireflies = Array.from({ length: 22 }, (_, i) => ({
    x: ((i * 271) % 991) / 991,
    y: 0.15 + ((i * 173) % 701) / 1000,
    drift: 0.5 + ((i * 53) % 40) / 40,
    phase: (i * 1.7) % TAU,
  }));
  return {
    rings,
    fireflies,
    selected: 0,
    drag: null, // { ring, lastPointerAngle }
    allSettled() {
      return rings.every((r) => r.settled);
    },
  };
}

// Shortest signed turn from `from` to `to`, in (-PI, PI].
function angleDelta(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}

// Which ring lies under a point, or -1. Points are canvas coordinates with
// the dial centred at (cx, cy).
export function ringAt(dial, cx, cy, x, y) {
  const d = Math.hypot(x - cx, y - cy);
  for (let i = 0; i < dial.rings.length; i += 1) {
    const r = dial.rings[i];
    if (Math.abs(d - r.radius) <= r.width / 2 + 6) return i;
  }
  return -1;
}

export function pointerAngle(cx, cy, x, y) {
  return Math.atan2(y - cy, x - cx);
}

// Begin turning a ring by hand. Returns false when the ring already rests.
export function beginDrag(dial, ringIndex, angle) {
  const ring = dial.rings[ringIndex];
  if (!ring || ring.settled) return false;
  dial.selected = ringIndex;
  dial.drag = { ring: ringIndex, last: angle };
  return true;
}

export function dragTo(dial, angle) {
  if (!dial.drag) return;
  const ring = dial.rings[dial.drag.ring];
  ring.angle += angleDelta(dial.drag.last, angle);
  dial.drag.last = angle;
}

export function endDrag() {
  // Settling is decided by the update step, not by the release itself.
}

// Turn the selected ring by a small step (the arrow keys), gently.
export function nudge(dial, step) {
  const ring = dial.rings[dial.selected];
  if (!ring || ring.settled) return;
  ring.angle += step;
}

export function selectNext(dial, dir) {
  const n = dial.rings.length;
  for (let k = 1; k <= n; k += 1) {
    const i = (((dial.selected + dir * k) % n) + n) % n;
    if (!dial.rings[i].settled) {
      dial.selected = i;
      return;
    }
  }
}

// One frame of the dial's own life: easing into notches, pulses fading, and —
// when the night is fully down — the last rings drifting home on their own.
export function updateDial(dial, dt, progress, onSettle) {
  for (const ring of dial.rings) {
    if (ring.pulse > 0) ring.pulse = Math.max(0, ring.pulse - dt * 0.7);
    if (ring.settled) continue;
    const beingDragged = dial.drag && dial.rings[dial.drag.ring] === ring;
    const gap = angleDelta(ring.angle + ringMarkerOffset(ring), ring.target);
    if (!beingDragged && Math.abs(gap) < 0.14) {
      ring.angle += gap * Math.min(1, dt * 5);
      if (Math.abs(gap) < 0.004) settleRing(dial, ring, onSettle);
    } else if (!beingDragged && progress >= 1) {
      ring.angle += gap * Math.min(1, dt * 0.35);
      if (Math.abs(gap) < 0.004) settleRing(dial, ring, onSettle);
    }
  }
}

// The marker sits at a fixed offset in each ring's frame; ring 0's marker is
// painted at the ring's own zero, the others a little way around.
export function ringMarkerOffset(ring) {
  return ring.paint === 'stars' ? 0 : ring.paint === 'phases' ? 0.9 : 1.8;
}

function settleRing(dial, ring, onSettle) {
  ring.angle += angleDelta(ring.angle + ringMarkerOffset(ring), ring.target);
  ring.settled = true;
  ring.pulse = 1;
  if (dial.selected === dial.rings.indexOf(ring)) selectNext(dial, 1);
  if (onSettle) onSettle(ring);
}

// ---- painting ------------------------------------------------------------

function drawSky(ctx, w, h, sky, time) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, sky.top);
  g.addColorStop(1, sky.low);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // The last of the dusk, a low glow that sinks as the night comes down.
  const glowY = h * (0.62 + sky.sink * 0.3);
  const rg = ctx.createRadialGradient(w / 2, glowY, 10, w / 2, glowY, w * 0.55);
  rg.addColorStop(0, sky.glow);
  rg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.globalAlpha = 0.5 - sky.sink * 0.28;
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  for (const s of SKY_STARS) {
    const tw = 0.6 + 0.4 * Math.sin(time * 0.0006 + s.tw * 6.28);
    ctx.globalAlpha = sky.star * tw * 0.8;
    ctx.fillStyle = '#e8ecff';
    ctx.beginPath();
    ctx.arc(s.x * w, s.y * h, s.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMoonPath(ctx, w, h, progress, sky) {
  // A thin arc across the upper sky; the travelling moon rides it as the
  // session deepens, so the whole arc of the night is visible at a glance.
  const cx = w / 2;
  const cy = h * 1.28;
  const r = h * 0.98;
  const a0 = Math.PI * 1.18;
  const a1 = Math.PI * 1.82;
  ctx.strokeStyle = 'rgba(210, 218, 245, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([2, 7]);
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a1);
  ctx.stroke();
  ctx.setLineDash([]);
  const a = a0 + (a1 - a0) * progress;
  const mx = cx + Math.cos(a) * r;
  const my = cy + Math.sin(a) * r;
  ctx.save();
  ctx.shadowColor = 'rgba(240, 238, 210, 0.8)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#f2ecd8';
  ctx.beginPath();
  ctx.arc(mx, my, 11, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = sky.top;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.arc(mx + 5, my - 3, 9, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

function ringBase(ctx, cx, cy, ring, selected, dim) {
  ctx.beginPath();
  ctx.arc(cx, cy, ring.radius, 0, TAU);
  ctx.strokeStyle = selected
    ? 'rgba(226, 220, 255, 0.30)'
    : 'rgba(206, 210, 240, 0.16)';
  ctx.lineWidth = ring.width;
  ctx.stroke();
  // The notch at the top, a small bright gate the marker is looking for.
  ctx.beginPath();
  ctx.arc(cx, cy, ring.radius, TOP - 0.05, TOP + 0.05);
  ctx.strokeStyle = `rgba(250, 240, 200, ${0.5 - dim * 0.15})`;
  ctx.lineWidth = ring.width * 0.9;
  ctx.stroke();
}

function drawStarsRing(ctx, cx, cy, ring) {
  for (let i = 0; i < ring.notches; i += 1) {
    const a = ring.angle + (i / ring.notches) * TAU;
    const x = cx + Math.cos(a) * ring.radius;
    const y = cy + Math.sin(a) * ring.radius;
    const big = i % 3 === 0;
    ctx.fillStyle = big ? 'rgba(240, 238, 255, 0.95)' : 'rgba(210, 214, 245, 0.6)';
    ctx.beginPath();
    ctx.arc(x, y, big ? 3.4 : 2, 0, TAU);
    ctx.fill();
  }
}

function drawPhasesRing(ctx, cx, cy, ring) {
  for (let i = 0; i < ring.notches; i += 1) {
    const a = ring.angle + (i / ring.notches) * TAU;
    const x = cx + Math.cos(a) * ring.radius;
    const y = cy + Math.sin(a) * ring.radius;
    const phase = i / ring.notches;
    ctx.fillStyle = 'rgba(238, 232, 205, 0.9)';
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, TAU);
    ctx.fill();
    // The shadowed part of this little moon, turning with its phase.
    ctx.fillStyle = 'rgba(24, 30, 58, 0.85)';
    ctx.beginPath();
    ctx.arc(x + Math.cos(phase * TAU) * 4.5, y, 6, 0, TAU);
    ctx.fill();
  }
}

function drawTideRing(ctx, cx, cy, ring, time) {
  ctx.lineWidth = ring.width * 0.42;
  for (let i = 0; i < ring.notches; i += 1) {
    const a0 = ring.angle + (i / ring.notches) * TAU + 0.06;
    const a1 = ring.angle + ((i + 0.62) / ring.notches) * TAU;
    const swell = 0.75 + 0.25 * Math.sin(time * 0.0009 + i * 1.3);
    ctx.strokeStyle = `rgba(150, 190, 235, ${0.5 * swell})`;
    ctx.beginPath();
    ctx.arc(cx, cy, ring.radius, a0, a1);
    ctx.stroke();
  }
}

function drawMarker(ctx, cx, cy, ring, dim) {
  const a = ring.angle + ringMarkerOffset(ring);
  const x = cx + Math.cos(a) * ring.radius;
  const y = cy + Math.sin(a) * ring.radius;
  const glow = ring.settled ? 14 + ring.pulse * 22 : 12;
  ctx.save();
  ctx.shadowColor = 'rgba(250, 240, 190, 0.9)';
  ctx.shadowBlur = glow;
  ctx.fillStyle = ring.settled ? '#fdf3c4' : '#f5eeda';
  ctx.beginPath();
  ctx.arc(x, y, ring.settled ? 6.5 : 5.5, 0, TAU);
  ctx.fill();
  ctx.restore();
  if (ring.pulse > 0) {
    ctx.strokeStyle = `rgba(250, 240, 190, ${ring.pulse * 0.5})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 10 + (1 - ring.pulse) * 26, 0, TAU);
    ctx.stroke();
  }
  void dim;
}

function drawCentreMoon(ctx, cx, cy, radius, progress) {
  // The sleeping moon at the heart of the dial. Its eye closes as the
  // session deepens; by full dark it is fast asleep.
  ctx.save();
  ctx.shadowColor = 'rgba(240, 236, 205, 0.55)';
  ctx.shadowBlur = 26;
  const g = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, radius * 0.1, cx, cy, radius);
  g.addColorStop(0, '#f7f1da');
  g.addColorStop(1, '#cfc39e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(160, 148, 108, 0.35)';
  for (const [dx, dy, r] of [[-0.35, 0.25, 0.16], [0.3, 0.42, 0.12], [0.42, -0.3, 0.1]]) {
    ctx.beginPath();
    ctx.arc(cx + dx * radius, cy + dy * radius, r * radius, 0, TAU);
    ctx.fill();
  }
  // The eye: one soft curve that sinks lower and flatter as the moon
  // falls asleep — awake and calm early, a closed sleeping curve late.
  const closed = progress;
  ctx.strokeStyle = 'rgba(70, 62, 44, 0.8)';
  ctx.lineWidth = Math.max(2, radius * 0.045);
  ctx.lineCap = 'round';
  ctx.beginPath();
  const ey = cy - radius * (0.14 - closed * 0.05);
  const ex = cx - radius * 0.05;
  const ew = radius * 0.3;
  ctx.arc(ex, ey, ew, Math.PI * (0.18 + closed * 0.07), Math.PI * (0.82 - closed * 0.07));
  ctx.stroke();
  // A small, contented mouth.
  ctx.beginPath();
  ctx.arc(cx + radius * 0.08, cy + radius * 0.3, radius * 0.14, Math.PI * 0.15, Math.PI * 0.8);
  ctx.stroke();
  ctx.restore();
}

function drawFireflies(ctx, w, h, dial, progress, time) {
  const ember = emberAt(progress);
  ctx.fillStyle = '#ffe9a8';
  for (const f of dial.fireflies) {
    const speed = f.drift * (1 - progress * 0.75);
    const x = (f.x + Math.sin(time * 0.00004 * speed + f.phase) * 0.012) * w;
    const y = (f.y + Math.cos(time * 0.00005 * speed + f.phase * 2) * 0.014) * h;
    const blink = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.00045 * f.drift + f.phase));
    ctx.globalAlpha = ember * blink * 0.75;
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Paint the whole turning scene. `fade` (0..1) is the closing veil: as it
// rises the dial sinks away and only the breathing circle will remain.
export function drawDial(ctx, w, h, dial, progress, time, fade) {
  const sky = skyAt(progress);
  drawSky(ctx, w, h, sky, time);
  drawMoonPath(ctx, w, h, progress, sky);
  const cx = w / 2;
  const cy = h / 2 + 12;
  ctx.save();
  ctx.globalAlpha = 1 - fade;
  for (let i = 0; i < dial.rings.length; i += 1) {
    const ring = dial.rings[i];
    ringBase(ctx, cx, cy, ring, i === dial.selected && !ring.settled, sky.sink);
    if (ring.paint === 'stars') drawStarsRing(ctx, cx, cy, ring);
    else if (ring.paint === 'phases') drawPhasesRing(ctx, cx, cy, ring);
    else drawTideRing(ctx, cx, cy, ring, time);
    drawMarker(ctx, cx, cy, ring, sky.sink);
  }
  drawCentreMoon(ctx, cx, cy, dial.rings[2].radius - dial.rings[2].width, progress);
  ctx.restore();
  drawFireflies(ctx, w, h, dial, progress, time);
}
