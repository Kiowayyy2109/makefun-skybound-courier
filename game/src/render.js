// Skybound Courier — every pixel: the dawn sky, the island chain, the aeroplane and
// the instrument panel. The renderer only reads the world; it never changes it, and
// its animations run off the world's clock so a staged scene is a fixed frame.

import { CAMERA, VIEW } from './config.js';
import { RUNWAYS } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const INK = '#0d1b2a';
const PAPER = '#f6f1e7';
const GOLD = '#f2b544';
const RED = '#d64541';

let camX = 0;
let camAlt = 40;
let holdCamera = false;
let popups = [];
let seenRings = 0;
let seenDrops = 0;

export function resetCamera() {
  camX = 0;
  camAlt = 40;
  popups = [];
  seenRings = 0;
  seenDrops = 0;
}

/**
 * Frame the camera on the plane at once, with the plane `anchor` of the way
 * across the screen. The live loop eases the camera instead; a staged scene is
 * drawn in a single frame, so it snaps.
 */
export function snapCamera(world, anchor) {
  camX = world.state.x - (VIEW.width * anchor) / CAMERA.scale;
  camAlt = Math.max(46, world.state.alt);
  holdCamera = true;
}

function lerp(a, b, t) { return a + (b - a) * t; }

function fmt(n, digits) {
  return n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** World altitude (m) to a screen y. */
function yOf(alt, cam) { return VIEW.height * 0.54 - (alt - cam.alt) * CAMERA.scale; }
/** World distance (m) to a screen x. */
function xOf(x, cam) { return (x - cam.x) * CAMERA.scale; }

function drawSky(ctx, cam, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#22386e');
  grad.addColorStop(0.42, '#5d8fc4');
  grad.addColorStop(0.72, '#c9a06b');
  grad.addColorStop(1, '#e8b06a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // The sun rides low ahead of the course, with a warm halo.
  const sunX = VIEW.width * 0.78 - cam.x * 0.6 % 400;
  const sunY = VIEW.height * 0.30;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  halo.addColorStop(0, 'rgba(255,214,140,0.85)');
  halo.addColorStop(0.25, 'rgba(255,190,110,0.35)');
  halo.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = '#ffd98c';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
  ctx.fill();
  // Far headlands, two parallax ridges.
  for (const [par, base, colour] of [[0.16, 0.60, 'rgba(70,95,145,0.38)'], [0.3, 0.66, 'rgba(52,74,116,0.5)']]) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, VIEW.height);
    for (let sx = 0; sx <= VIEW.width; sx += 16) {
      const wx = cam.x + sx / CAMERA.scale;
      const h = 60 + 44 * Math.sin(wx * 0.0016 * par * 6 + par * 40) + 26 * Math.sin(wx * 0.011 * par * 6);
      ctx.lineTo(sx, VIEW.height * base - h * 0.34 - (cam.alt - 40) * CAMERA.scale * par * 0.4);
    }
    ctx.lineTo(VIEW.width, VIEW.height);
    ctx.closePath();
    ctx.fill();
  }
  void time;
}

function cloudShape(ctx, x, y, s, colour) {
  ctx.fillStyle = colour;
  const puffs = [
    [0, 0, 46, 17], [-30, 5, 30, 13], [32, 4, 34, 14], [2, -10, 30, 14],
    [17, -5, 27, 13], [-15, -6, 26, 12],
  ];
  for (const [dx, dy, rx, ry] of puffs) {
    ctx.beginPath();
    ctx.ellipse(x + dx * s, y + dy * s, rx * s, ry * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTerrain(ctx, world, cam) {
  const { state, decor } = world;
  const seaY = yOf(0, cam);
  // Sea.
  const sea = ctx.createLinearGradient(0, seaY, 0, VIEW.height);
  sea.addColorStop(0, '#1b7a8c');
  sea.addColorStop(1, '#0a3542');
  ctx.fillStyle = sea;
  ctx.fillRect(0, seaY, VIEW.width, VIEW.height - seaY);
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 26; i += 1) {
    const wx = Math.floor((cam.x - 80) / 90) * 90 + i * 90;
    const sx = xOf(wx, cam);
    const sy = seaY + 14 + ((wx * 37) % 130);
    if (sy > VIEW.height - 8) continue;
    const wobble = Math.sin(state.time * 1.7 + wx) * 5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + 16, sy - 4 + wobble * 0.2, sx + 34, sy);
    ctx.stroke();
  }
  // Island ground profile: each landmass is its own filled shape, closed at sea
  // level, so the sea stays visible in the gaps between the islands.
  const startX = cam.x - 60;
  const endX = cam.x + VIEW.width / CAMERA.scale + 60;
  const ground = ctx.createLinearGradient(0, yOf(230, cam), 0, VIEW.height);
  ground.addColorStop(0, '#4c8a4f');
  ground.addColorStop(0.25, '#3a6e42');
  ground.addColorStop(1, '#123a2e');
  ctx.fillStyle = ground;
  let inLand = false;
  for (let wx = startX; wx <= endX; wx += 12) {
    const gy = world.groundAt(wx);
    const sx = xOf(wx, cam);
    if (gy > 0.5 && !inLand) {
      ctx.beginPath();
      ctx.moveTo(sx, yOf(0, cam) + 4);
      inLand = true;
    }
    if (inLand) {
      ctx.lineTo(sx, yOf(gy, cam));
      if (gy <= 0.5) {
        ctx.lineTo(sx, yOf(0, cam) + 4);
        ctx.closePath();
        ctx.fill();
        inLand = false;
      }
    }
  }
  if (inLand) {
    ctx.lineTo(xOf(endX, cam), yOf(0, cam) + 4);
    ctx.closePath();
    ctx.fill();
  }
  // Sandy rim where land meets the sea.
  ctx.strokeStyle = '#e6d29b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let wx = startX; wx <= endX; wx += 12) {
    const gy = world.groundAt(wx);
    if (gy <= 1) continue;
    const sx = xOf(wx, cam);
    const sy = yOf(gy, cam);
    if (wx === startX) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  }
  ctx.stroke();
  // Runways: dark strips with thresholds and a dashed centreline.
  for (const runway of RUNWAYS) {
    const x0 = xOf(runway.x0, cam);
    const x1 = xOf(runway.x1, cam);
    const y = yOf(runway.alt, cam);
    if (x1 < -80 || x0 > VIEW.width + 80) continue;
    ctx.fillStyle = '#2e3138';
    ctx.fillRect(x0, y - 3, x1 - x0, 9);
    ctx.fillStyle = '#f4f4f4';
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect(x0 + 6 + i * 12, y - 2, 7, 5);
      ctx.fillRect(x1 - 30 + i * 12, y - 2, 7, 5);
    }
    ctx.fillRect(x0, y - 3, x1 - x0, 1.6);
    for (let wx = runway.x0 + 70; wx < runway.x1 - 50; wx += 46) {
      ctx.fillRect(xOf(wx, cam), y - 0.5, 22, 2);
    }
    ctx.fillStyle = PAPER;
    ctx.font = '700 13px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(runway.home ? 'HOME STRIP 09' : 'DEPARTURE 09', (x0 + x1) / 2, y - 12);
  }
  // Palms and houses.
  for (const palm of decor.palms) {
    const sx = xOf(palm.x, cam);
    if (sx < -40 || sx > VIEW.width + 40) continue;
    const sy = yOf(palm.alt, cam);
    ctx.strokeStyle = '#5b4632';
    ctx.lineWidth = 3.4 * palm.s;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + 4 * palm.s, sy - 14 * palm.s, sx + 9 * palm.s, sy - 24 * palm.s);
    ctx.stroke();
    ctx.strokeStyle = '#2f7a3d';
    ctx.lineWidth = 2.6 * palm.s;
    for (let f = 0; f < 5; f += 1) {
      const a = -0.4 - f * 0.42;
      ctx.beginPath();
      ctx.moveTo(sx + 9 * palm.s, sy - 24 * palm.s);
      ctx.quadraticCurveTo(
        sx + 9 * palm.s + Math.cos(a) * 13 * palm.s, sy - 24 * palm.s + Math.sin(a) * 9 * palm.s - 4,
        sx + 9 * palm.s + Math.cos(a) * 20 * palm.s, sy - 24 * palm.s + Math.sin(a) * 15 * palm.s + 3,
      );
      ctx.stroke();
    }
  }
  for (const house of decor.houses) {
    const sx = xOf(house.x, cam);
    if (sx < -50 || sx > VIEW.width + 50) continue;
    const sy = yOf(house.alt, cam);
    ctx.fillStyle = '#efe3c8';
    ctx.fillRect(sx - house.w / 2, sy - 15, house.w, 15);
    ctx.fillStyle = '#b0492f';
    ctx.beginPath();
    ctx.moveTo(sx - house.w / 2 - 3, sy - 15);
    ctx.lineTo(sx, sy - 25);
    ctx.lineTo(sx + house.w / 2 + 3, sy - 15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd98c';
    ctx.fillRect(sx - 3, sy - 10, 6, 6);
  }
  // The lighthouse on the last island before home.
  const lh = decor.lighthouse;
  const lx = xOf(lh.x, cam);
  if (lx > -80 && lx < VIEW.width + 80) {
    const ly = yOf(lh.alt, cam);
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = i % 2 ? '#e8e2d4' : RED;
      ctx.fillRect(lx - 8 + i * 0.7, ly - 18 - i * 13, 16 - i * 1.4, 13);
    }
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(lx, ly - 88, 7, 0, Math.PI * 2);
    ctx.fill();
    const beam = ctx.createLinearGradient(lx, ly - 88, lx + 190, ly - 108);
    beam.addColorStop(0, 'rgba(255,233,168,0.5)');
    beam.addColorStop(1, 'rgba(255,233,168,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(lx, ly - 88);
    ctx.lineTo(lx + 200, ly - 122);
    ctx.lineTo(lx + 200, ly - 62);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRingsAndWeather(ctx, world, cam) {
  const { state } = world;
  for (const ring of world.rings) {
    const sx = xOf(ring.x, cam);
    if (sx < -90 || sx > VIEW.width + 90) continue;
    const sy = yOf(ring.alt, cam);
    const r = ring.r * CAMERA.scale;
    ctx.save();
    if (ring.passed) ctx.globalAlpha = 0.25;
    else if (ring.missed) ctx.globalAlpha = 0.4;
    ctx.strokeStyle = ring.missed ? '#8a8f98' : GOLD;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = ring.missed ? '#565b63' : '#c47f17';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 6, 0, Math.PI * 2);
    ctx.stroke();
    if (!ring.passed && !ring.missed) {
      ctx.fillStyle = 'rgba(242,181,68,0.16)';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  for (const storm of world.storms) {
    const sx = xOf(storm.x, cam);
    if (sx < -160 || sx > VIEW.width + 160) continue;
    const sy = yOf(storm.alt, cam);
    cloudShape(ctx, sx, sy, 1.5, 'rgba(38,44,58,0.92)');
    cloudShape(ctx, sx - 34, sy + 12, 1.0, 'rgba(28,33,46,0.92)');
    ctx.strokeStyle = 'rgba(150,180,220,0.55)';
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 26, sy + 22);
      ctx.lineTo(sx + i * 26 - 7, sy + 52);
      ctx.stroke();
    }
    if (Math.sin(state.time * 2.1 + storm.x) > 0.965) {
      ctx.strokeStyle = '#ffe66d';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(sx + 8, sy + 18);
      ctx.lineTo(sx - 4, sy + 44);
      ctx.lineTo(sx + 6, sy + 44);
      ctx.lineTo(sx - 8, sy + 74);
      ctx.stroke();
    }
  }
  for (const flock of world.flocks) {
    const sx = xOf(flock.x, cam);
    if (sx < -60 || sx > VIEW.width + 60) continue;
    const sy = yOf(flock.alt, cam);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    for (let b = 0; b < 4; b += 1) {
      const bx = sx + (b % 2) * 22 - 12;
      const by = sy + Math.floor(b / 2) * 13 - 6;
      const flap = Math.sin(flock.flap + b * 1.3) * 5;
      ctx.beginPath();
      ctx.moveTo(bx - 8, by - flap);
      ctx.quadraticCurveTo(bx - 2, by + 3, bx, by);
      ctx.quadraticCurveTo(bx + 2, by + 3, bx + 8, by - flap);
      ctx.stroke();
    }
  }
  if (state.parcel) {
    const p = state.parcel;
    const sx = xOf(p.x, cam);
    const sy = yOf(p.alt, cam);
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx - 11, sy - 16);
    ctx.lineTo(sx - 4, sy);
    ctx.moveTo(sx + 11, sy - 16);
    ctx.lineTo(sx + 4, sy);
    ctx.stroke();
    ctx.fillStyle = '#f2e3c2';
    ctx.beginPath();
    ctx.arc(sx, sy - 15, 12, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#b0492f';
    ctx.fillRect(sx - 6, sy, 12, 10);
    ctx.strokeStyle = '#7c2d1e';
    ctx.strokeRect(sx - 6, sy, 12, 10);
  }
}

function drawPlane(ctx, world, cam) {
  const { state } = world;
  const px = xOf(state.x, cam);
  const py = yOf(state.alt, cam) + (state.shake > 0 ? Math.sin(state.time * 61) * 3.4 * state.shake : 0);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-state.pitch * 0.92);
  // Propeller wash and spinner.
  ctx.fillStyle = 'rgba(230,236,244,0.35)';
  ctx.beginPath();
  ctx.ellipse(40, -2, 5, 24 + Math.sin(state.time * 47) * 3, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail and fuselage.
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(-30, -4);
  ctx.lineTo(-44, -20);
  ctx.lineTo(-36, -20);
  ctx.lineTo(-24, -6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f4efe4';
  ctx.beginPath();
  ctx.moveTo(-38, 2);
  ctx.quadraticCurveTo(-40, -9, -24, -11);
  ctx.lineTo(16, -12);
  ctx.quadraticCurveTo(36, -11, 41, -3);
  ctx.quadraticCurveTo(42, 4, 30, 7);
  ctx.lineTo(-24, 8);
  ctx.quadraticCurveTo(-37, 8, -38, 2);
  ctx.fill();
  ctx.fillStyle = RED;
  ctx.fillRect(-24, 2.5, 58, 3.4);
  // Cockpit glass and the mail satchel emblem.
  ctx.fillStyle = '#9fd3e8';
  ctx.beginPath();
  ctx.moveTo(10, -11);
  ctx.lineTo(24, -10.4);
  ctx.quadraticCurveTo(28, -6, 24, -3.4);
  ctx.lineTo(11, -3.8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#8a6d1f';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-12, -6.4, 11, 7.4);
  ctx.beginPath();
  ctx.moveTo(-12, -6.4);
  ctx.lineTo(-6.5, -2.6);
  ctx.lineTo(-1, -6.4);
  ctx.stroke();
  // High wing and struts.
  ctx.fillStyle = '#e8e2d2';
  ctx.fillRect(-12, -19, 30, 5.4);
  ctx.fillStyle = RED;
  ctx.fillRect(-12, -19, 30, 2);
  ctx.strokeStyle = '#9aa0a8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-4, -13);
  ctx.lineTo(-8, -4);
  ctx.moveTo(12, -13.4);
  ctx.lineTo(10, -4);
  ctx.stroke();
  // Wheels while the gear is down.
  if (state.onGround || state.alt - world.groundAt(state.x) < 26) {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(-8, 13, 5, 0, Math.PI * 2);
    ctx.arc(20, 13, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(-8, 8);
    ctx.lineTo(-8, 12);
    ctx.moveTo(20, 8);
    ctx.lineTo(20, 12);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTape(ctx, x, y, h, value, unit, stepMajor, label) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,18,32,0.78)';
  ctx.fillRect(x, y, 74, h);
  ctx.strokeStyle = 'rgba(246,241,231,0.5)';
  ctx.strokeRect(x, y, 74, h);
  ctx.beginPath();
  ctx.rect(x, y, 74, h);
  ctx.clip();
  const midY = y + h / 2;
  ctx.fillStyle = PAPER;
  ctx.font = '600 12px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'right';
  const first = Math.floor((value - 3.2 * stepMajor) / stepMajor) * stepMajor;
  for (let v = first; v < value + 3.4 * stepMajor; v += stepMajor) {
    if (v < 0) continue;
    const ty = midY + (value - v) * (h / (6.4 * stepMajor));
    if (ty < y - 12 || ty > y + h + 12) continue;
    ctx.fillRect(x + 52, ty - 1, 14, 2);
    ctx.fillText(String(Math.round(v)), x + 48, ty + 4);
  }
  ctx.restore();
  ctx.fillStyle = GOLD;
  ctx.fillRect(x + 6, y + h / 2 - 13, 62, 26);
  ctx.fillStyle = INK;
  ctx.font = '700 17px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(fmt(Math.max(0, value), 0), x + 37, y + h / 2 + 6);
  ctx.fillStyle = PAPER;
  ctx.font = '600 11px ui-monospace, Menlo, monospace';
  ctx.fillText(label + ' ' + unit, x + 37, y - 8);
}

function drawAttitude(ctx, world, x, y) {
  const { state } = world;
  ctx.save();
  ctx.fillStyle = 'rgba(8,18,32,0.78)';
  ctx.beginPath();
  ctx.arc(x, y, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 46, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-state.pitch * 0.25);
  ctx.translate(0, state.pitch * 120);
  ctx.fillStyle = '#5d8fc4';
  ctx.fillRect(-52, -60, 104, 62);
  ctx.fillStyle = '#7a5a36';
  ctx.fillRect(-52, 2, 104, 60);
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-52, 1);
  ctx.lineTo(52, 1);
  ctx.stroke();
  ctx.lineWidth = 1.4;
  for (const off of [-24, -12, 14, 26]) {
    const w = off % 24 === 0 ? 18 : 11;
    ctx.beginPath();
    ctx.moveTo(-w, off);
    ctx.lineTo(w, off);
    ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-26, 0);
  ctx.lineTo(-8, 0);
  ctx.lineTo(0, 6);
  ctx.lineTo(8, 0);
  ctx.lineTo(26, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 52, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(246,241,231,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = PAPER;
  ctx.font = '600 11px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y + 70);
}

function drawHud(ctx, world) {
  const { state } = world;
  const knots = state.speed * 1.944;
  const feet = state.alt * 3.281;
  drawTape(ctx, 26, 250, 300, knots, 'KT', 20, 'SPD');
  drawTape(ctx, VIEW.width - 100, 250, 300, feet, 'FT', 200, 'ALT');
  drawAttitude(ctx, world, 118, VIEW.height - 108);
  // Vertical speed and heading cluster, bottom centre.
  ctx.fillStyle = 'rgba(8,18,32,0.78)';
  ctx.fillRect(VIEW.width / 2 - 168, VIEW.height - 66, 336, 44);
  ctx.strokeStyle = 'rgba(246,241,231,0.5)';
  ctx.strokeRect(VIEW.width / 2 - 168, VIEW.height - 66, 336, 44);
  ctx.fillStyle = PAPER;
  ctx.font = '700 19px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  const vs = Math.round(state.vy * 196.85 / 10) * 10;
  ctx.fillText('HDG 090°', VIEW.width / 2 - 96, VIEW.height - 38);
  ctx.fillText('V/S ' + (vs > 0 ? '+' : '') + vs, VIEW.width / 2 + 22, VIEW.height - 38);
  ctx.fillText('THR ' + Math.round(state.throttle * 100) + '%', VIEW.width / 2 + 128, VIEW.height - 38);
  // Score, rings and mail, top left.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(8,18,32,0.78)';
  ctx.fillRect(26, 24, 300, 92);
  ctx.strokeStyle = 'rgba(246,241,231,0.5)';
  ctx.strokeRect(26, 24, 300, 92);
  ctx.fillStyle = PAPER;
  ctx.font = '700 21px ui-monospace, Menlo, monospace';
  ctx.fillText('SCORE ' + fmt(Math.floor(state.score), 0), 42, 56);
  ctx.font = '600 16px ui-monospace, Menlo, monospace';
  ctx.fillText('RINGS ' + state.ringsPassed + ' / ' + world.rings.length, 42, 82);
  ctx.fillText('MAIL DELIVERED ' + state.dropsHit + ' / ' + world.villages.length, 42, 106);
  // Fuel and hull, top right.
  ctx.fillStyle = 'rgba(8,18,32,0.78)';
  ctx.fillRect(VIEW.width - 326, 24, 300, 92);
  ctx.strokeRect(VIEW.width - 326, 24, 300, 92);
  ctx.font = '600 14px ui-monospace, Menlo, monospace';
  ctx.fillStyle = PAPER;
  ctx.fillText('FUEL', VIEW.width - 310, 52);
  ctx.fillText('HULL', VIEW.width - 310, 90);
  ctx.fillStyle = state.fuel < 25 ? RED : '#58b368';
  ctx.fillRect(VIEW.width - 252, 40, state.fuel * 2.1, 13);
  ctx.fillStyle = state.hull < 40 ? RED : '#7fb2e0';
  ctx.fillRect(VIEW.width - 252, 78, state.hull * 2.1, 13);
  ctx.strokeStyle = 'rgba(246,241,231,0.6)';
  ctx.strokeRect(VIEW.width - 252, 40, 210, 13);
  ctx.strokeRect(VIEW.width - 252, 78, 210, 13);
  // Target banner, top centre.
  const target = world.nextTarget();
  const dist = Math.max(0, Math.round(target.x - state.x));
  ctx.fillStyle = 'rgba(8,18,32,0.78)';
  ctx.fillRect(VIEW.width / 2 - 190, 24, 380, 46);
  ctx.strokeStyle = GOLD;
  ctx.strokeRect(VIEW.width / 2 - 190, 24, 380, 46);
  ctx.fillStyle = GOLD;
  ctx.font = '700 19px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText((target.kind === 'ring' ? '▸ NEXT RING · ' : '▸ HOME RUNWAY · ') + fmt(dist, 0) + ' m', VIEW.width / 2, 54);
  // Course progress along the bottom.
  const px0 = 400;
  const px1 = VIEW.width - 400;
  const py = VIEW.height - 14;
  ctx.strokeStyle = 'rgba(246,241,231,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px0, py);
  ctx.lineTo(px1, py);
  ctx.stroke();
  for (const ring of world.rings) {
    ctx.fillStyle = ring.passed ? '#58b368' : GOLD;
    ctx.beginPath();
    ctx.arc(px0 + (ring.x / 9200) * (px1 - px0), py, 4.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const village of world.villages) {
    ctx.fillStyle = village.served ? '#58b368' : '#7fb2e0';
    ctx.fillRect(px0 + (village.x / 9200) * (px1 - px0) - 4, py - 4, 8, 8);
  }
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.moveTo(px0 + (state.x / 9200) * (px1 - px0), py - 9);
  ctx.lineTo(px0 + (state.x / 9200) * (px1 - px0) + 6, py + 5);
  ctx.lineTo(px0 + (state.x / 9200) * (px1 - px0) - 6, py + 5);
  ctx.closePath();
  ctx.fill();
  // Floating score popups.
  popups = popups.filter((p) => state.time - p.at < 1.5);
  ctx.textAlign = 'center';
  for (const popup of popups) {
    const age = state.time - popup.at;
    ctx.globalAlpha = Math.max(0, 1 - age / 1.5);
    ctx.fillStyle = GOLD;
    ctx.font = '700 30px ui-monospace, Menlo, monospace';
    ctx.fillText(popup.text, VIEW.width / 2, 150 - age * 26);
  }
  ctx.globalAlpha = 1;
}

function panel(ctx, w, h) {
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  ctx.fillStyle = 'rgba(7,15,27,0.82)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  return { x, y };
}

function drawTitle(ctx, world) {
  const { x, y } = panel(ctx, 760, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = '700 25px Georgia, serif';
  ctx.fillText('M E R I D I A N   A I R', VIEW.width / 2, y + 58);
  ctx.fillStyle = PAPER;
  ctx.font = '700 64px Georgia, serif';
  ctx.fillText('SKYBOUND COURIER', VIEW.width / 2, y + 128);
  ctx.font = 'italic 21px Georgia, serif';
  ctx.fillStyle = '#cfe0f2';
  ctx.fillText('One dawn sortie across the island chain — rings, mail and a strip to come home to.', VIEW.width / 2, y + 166);
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = PAPER;
  const lines = [
    'Fly the golden rings — 150 points each, and the sortie is scored on all of them.',
    'Drop a mail parcel over each of the three villages (SPACE as you pass overhead).',
    'Mind the storm cells and the bird flocks: the hull only takes so much.',
    'Throttle with ← → · pitch with ↑ ↓ · then land gently on the HOME STRIP:',
    'slow, shallow and on the tarmac — a firm arrival still counts, a fast one does not.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, y + 214 + i * 30));
  ctx.fillStyle = GOLD;
  ctx.font = '700 23px ui-monospace, Menlo, monospace';
  ctx.fillText('PRESS ENTER TO FLY', VIEW.width / 2, y + 408);
  void x;
  void world;
}

function drawOver(ctx, world) {
  const { state } = world;
  const { y } = panel(ctx, 720, 440);
  ctx.textAlign = 'center';
  ctx.fillStyle = state.success ? '#58b368' : RED;
  ctx.font = '700 46px Georgia, serif';
  ctx.fillText(state.success ? 'MISSION COMPLETE' : 'SORTIE OVER', VIEW.width / 2, y + 76);
  ctx.fillStyle = PAPER;
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText(state.reason, VIEW.width / 2, y + 116);
  ctx.font = '19px ui-monospace, Menlo, monospace';
  const rows = [
    ['SCORE', fmt(Math.floor(state.score), 0)],
    ['RINGS', state.ringsPassed + ' / ' + world.rings.length],
    ['MAIL DELIVERED', state.dropsHit + ' / ' + world.villages.length],
    ['TIME', fmt(state.time, 1) + ' s'],
    ['FUEL LEFT', fmt(state.fuel, 0) + ' %'],
    ['HULL', fmt(Math.max(0, state.hull), 0) + ' %'],
  ];
  if (state.landingRating) rows.push(['LANDING', state.landingRating]);
  rows.forEach((row, i) => {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#cfe0f2';
    ctx.fillText(row[0], VIEW.width / 2 - 26, y + 168 + i * 33);
    ctx.textAlign = 'left';
    ctx.fillStyle = PAPER;
    ctx.fillText(row[1], VIEW.width / 2 + 26, y + 168 + i * 33);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = '700 21px ui-monospace, Menlo, monospace';
  ctx.fillText('PRESS ENTER TO FLY AGAIN', VIEW.width / 2, y + 168 + rows.length * 33 + 26);
}

/** Draw one frame. `screen` is one of SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER. */
export function draw(ctx, world, screen) {
  const { state } = world;
  if (state.ringsPassed > seenRings) {
    popups.push({ text: '+150 · RING', at: state.time });
    seenRings = state.ringsPassed;
  }
  if (state.dropsHit > seenDrops) {
    popups.push({ text: '+200 · MAIL DELIVERED', at: state.time });
    seenDrops = state.dropsHit;
  }
  const targetX = state.x - (VIEW.width * CAMERA.anchorX) / CAMERA.scale;
  if (holdCamera) {
    holdCamera = false;
  } else {
    camX = lerp(camX, targetX, 0.5);
    if (screen === SCREEN_TITLE && state.time < 0.1) camX = targetX;
    camAlt = lerp(camAlt, Math.max(46, state.alt), 1 - Math.exp(-CAMERA.follow * 0.016));
  }
  const cam = { x: camX, alt: camAlt };
  drawSky(ctx, cam, state.time);
  for (const cloud of world.decor.clouds) {
    const sx = xOf(cloud.x, { x: cam.x * (0.55 + cloud.layer * 0.3), alt: cam.alt });
    const sy = yOf(cloud.alt, cam) + cloud.layer * 26;
    if (sx < -140 || sx > VIEW.width + 140) continue;
    cloudShape(ctx, sx, sy, cloud.s, 'rgba(250,244,230,0.75)');
  }
  drawTerrain(ctx, world, cam);
  drawRingsAndWeather(ctx, world, cam);
  drawPlane(ctx, world, cam);
  drawHud(ctx, world);
  if (screen === SCREEN_TITLE) drawTitle(ctx, world);
  if (screen === SCREEN_OVER) drawOver(ctx, world);
}
