import * as THREE from 'three';
import { FACTION_INFO, TOKEN_INFO, type ArtSpec, type CardDef, type Faction } from '../game/cards';
import { createSeededRandom } from '../utils/random';

export const ART_W = 512;
export const ART_H = 716;
const HEAD = '"Oxanium", "Segoe UI", sans-serif';
const BODY = '"Barlow Semi Condensed", "Segoe UI", sans-serif';
const TITLE = '"VigilDigits", "Bangers", "Oxanium", "Segoe UI", sans-serif';
const INK = '#14110f';
const PAPER = '#fffaf0';

/** Lighten (f > 0) or darken (f < 0) a #rrggbb colour. */
function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const ch = (v: number) => Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f));
  const r = ch((n >> 16) & 255); const g = ch((n >> 8) & 255); const b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

type Ctx = CanvasRenderingContext2D;

interface Palette { frame: string; glow: string; dark: string; sky1: string; sky2: string; accent: string; villain: boolean }

function paletteFor(def: CardDef): Palette {
  if (def.kind === 'hero') {
    const f = FACTION_INFO[def.faction];
    return { frame: f.color, glow: f.color, dark: f.dark, sky1: f.dark, sky2: def.art.accent, accent: def.art.accent, villain: false };
  }
  switch (def.kind) {
    case 'villain': return { frame: '#ff2d55', glow: '#ff2d55', dark: '#1a0508', sky1: '#12040a', sky2: def.art.accent, accent: def.art.accent, villain: true };
    case 'bystander': return { frame: '#ffe6a8', glow: '#ffd27a', dark: '#2a2010', sky1: '#141a2a', sky2: '#ffb46b', accent: '#fff2c4', villain: false };
    case 'wound': return { frame: '#8a1a1a', glow: '#ff2d2d', dark: '#1a0505', sky1: '#0e0404', sky2: '#6a0a0a', accent: '#ff3d3d', villain: true };
    case 'strike': return { frame: '#ff2d2d', glow: '#ff2d2d', dark: '#200505', sky1: '#100206', sky2: '#ff2d2d', accent: '#ff6d6d', villain: true };
    case 'twist': return { frame: '#b46bff', glow: '#b46bff', dark: '#14062a', sky1: '#08041a', sky2: '#b46bff', accent: '#e0b0ff', villain: true };
    case 'mastermind': return { frame: '#ffcc4d', glow: '#ff3d6d', dark: '#1a0510', sky1: '#0c0208', sky2: '#ff3d6d', accent: '#ffcc4d', villain: true };
    case 'tactic': return { frame: '#ffcc4d', glow: '#ff3d6d', dark: '#1a0510', sky1: '#0c0208', sky2: '#ff3d6d', accent: '#ffcc4d', villain: true };
    case 'scheme': return { frame: '#b46bff', glow: '#b46bff', dark: '#14062a', sky1: '#060312', sky2: '#7a3dff', accent: '#e0b0ff', villain: true };
  }
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ---------------- scene ----------------

function drawSkyline(ctx: Ctx, x: number, y: number, w: number, h: number, pal: Palette, rng: () => number): void {
  // bright comic daytime: flat sky, sunburst rays, puffy inked clouds, flat-coloured buildings with ink outlines
  const skyTop = pal.villain ? '#ffb347' : '#5ab8ff';
  const skyLow = pal.villain ? '#fff07a' : '#d8f2ff';
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, skyTop);
  sky.addColorStop(1, skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);
  // sunburst behind the figure
  const cx = x + w / 2;
  const cy = y + h * 0.42;
  ctx.save();
  ctx.fillStyle = hexA(shade(pal.accent, 0.35), 0.45);
  for (let i = 0; i < 16; i += 1) {
    const a0 = (i / 16) * Math.PI * 2;
    const a1 = a0 + Math.PI / 16;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a0) * w, cy + Math.sin(a0) * w);
    ctx.lineTo(cx + Math.cos(a1) * w, cy + Math.sin(a1) * w);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // clouds
  ctx.save();
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#ffffff';
  for (let k = 0; k < 2; k += 1) {
    const qx = x + w * (0.1 + rng() * 0.8);
    const qy = y + h * (0.1 + rng() * 0.2);
    const r = 16 + rng() * 10;
    ctx.beginPath();
    for (const [dx, dy, rr] of [[0, 0, 1], [r * 1.1, -r * 0.4, 1.2], [r * 2.2, 0, 0.9]] as const) {
      ctx.moveTo(qx + dx + r * rr, qy + dy);
      ctx.arc(qx + dx, qy + dy, r * rr, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.fill();
  }
  ctx.restore();
  // two layers of flat buildings
  const cols = ['#ffd23d', '#ff6a5a', '#5aa8ff', '#6ad48a', '#ff9a3d', '#ffffff', '#ff8ac8', '#b48aff'];
  for (let layer = 0; layer < 2; layer += 1) {
    const base = y + h * (0.6 + layer * 0.14);
    let bx = x - 10;
    while (bx < x + w + 10) {
      const bw = 26 + rng() * 30;
      const bh = (50 + rng() * 120) * (1 - layer * 0.3);
      const top = base - bh;
      const col = cols[Math.floor(rng() * cols.length)];
      ctx.fillStyle = layer === 0 ? shade(col, 0.45) : col;
      ctx.fillRect(bx, top, bw, y + h - top);
      // windows
      ctx.fillStyle = layer === 0 ? 'rgba(90,150,220,0.35)' : '#9fd6ff';
      for (let wy = top + 8; wy < y + h - 6; wy += 13) {
        for (let wx = bx + 5; wx < bx + bw - 8; wx += 10) ctx.fillRect(wx, wy, 5, 7);
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = layer === 0 ? 2 : 3;
      ctx.strokeRect(bx, top, bw, y + h - top + 4);
      bx += bw + rng() * 6;
    }
  }
}

// ---------------- figure ----------------

type P = [number, number];

function limb(ctx: Ctx, pts: P[], width: number): void {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}

function drawFigure(target: Ctx, cx: number, baseY: number, scale: number, art: ArtSpec, pal: Palette): void {
  const cv = document.createElement('canvas');
  cv.width = 460;
  cv.height = 360;
  const ctx = cv.getContext('2d')!;
  const ox = 230;
  const oy = 350;
  const bw = { broad: 1.25, slim: 1, hulk: 1.6, wisp: 0.85 }[art.build];
  const tall = art.build === 'hulk' ? 0.92 : art.build === 'wisp' ? 1.05 : 1;
  const crouch = art.pose === 'crouch' ? 0.82 : 1;
  const lean = art.pose === 'lunge' ? 0.22 : art.pose === 'crouch' ? 0.1 : 0;
  const hip: P = [ox, oy - 150 * tall * crouch];
  const neck: P = [hip[0] + Math.sin(lean) * 120, hip[1] - 120 * tall * Math.cos(lean)];
  const sh = 46 * bw;
  const lSh: P = [neck[0] - sh, neck[1] + 14];
  const rSh: P = [neck[0] + sh, neck[1] + 14];

  const suit = art.accent.length === 7 ? art.accent : '#ffd23d';
  const capeCol = pal.villain ? shade(suit, -0.45) : shade(pal.frame.length === 7 ? pal.frame : suit, -0.2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = capeCol;

  // cape
  if (art.cape) {
    ctx.beginPath();
    ctx.moveTo(lSh[0] + 6, lSh[1]);
    ctx.bezierCurveTo(lSh[0] - 50, hip[1], ox - 105, oy - 30, ox - 95 - lean * 160, oy);
    ctx.lineTo(ox - 40, oy - 20);
    ctx.lineTo(ox + 30, oy - 10);
    ctx.lineTo(ox + 85 - lean * 100, oy);
    ctx.bezierCurveTo(ox + 100, oy - 60, rSh[0] + 40, hip[1], rSh[0] - 6, rSh[1]);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = suit;
  ctx.strokeStyle = suit;

  // legs
  const legW = 31 * bw;
  const stance = art.pose === 'lunge' ? 70 : art.pose === 'crouch' ? 60 : 34;
  if (art.build === 'wisp') {
    ctx.beginPath();
    ctx.moveTo(hip[0] - 30, hip[1]);
    ctx.quadraticCurveTo(hip[0] - 10, oy - 30, hip[0] - 4, oy);
    ctx.quadraticCurveTo(hip[0] + 20, oy - 40, hip[0] + 30, hip[1]);
    ctx.fill();
  } else {
    const kneeY = hip[1] + (oy - hip[1]) * 0.5;
    limb(ctx, [[hip[0] - 14 * bw, hip[1]], [hip[0] - stance * 0.7, kneeY + (art.pose === 'crouch' ? -10 : 0)], [hip[0] - stance, oy]], legW);
    limb(ctx, [[hip[0] + 14 * bw, hip[1]], [hip[0] + stance * 0.6 + (art.pose === 'lunge' ? 30 : 0), kneeY], [hip[0] + stance, oy]], legW);
  }

  // torso
  ctx.beginPath();
  ctx.moveTo(lSh[0] - 6, lSh[1] - 4);
  ctx.lineTo(rSh[0] + 6, rSh[1] - 4);
  ctx.lineTo(hip[0] + 24 * bw, hip[1] + 8);
  ctx.lineTo(hip[0] - 24 * bw, hip[1] + 8);
  ctx.closePath();
  ctx.fill();
  // pauldrons
  if (art.build === 'broad' || art.build === 'hulk') {
    for (const s of [lSh, rSh]) {
      ctx.beginPath();
      ctx.ellipse(s[0], s[1], 24 * bw, 18 * bw, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // arms
  const armW = 24 * bw;
  const hands: P[] = [];
  const armL: P[] = [lSh];
  const armR: P[] = [rSh];
  switch (art.pose) {
    case 'fist':
      armL.push([lSh[0] - 30, lSh[1] + 60], [lSh[0] - 16, lSh[1] + 120]);
      armR.push([rSh[0] + 40, rSh[1] - 50], [rSh[0] + 30, rSh[1] - 120]);
      break;
    case 'cast':
      armL.push([lSh[0] - 50, lSh[1] - 10], [lSh[0] - 70, lSh[1] - 70]);
      armR.push([rSh[0] + 50, rSh[1] - 10], [rSh[0] + 70, rSh[1] - 70]);
      break;
    case 'lunge':
      armL.push([lSh[0] - 50, lSh[1] + 50], [lSh[0] - 80, lSh[1] + 90]);
      armR.push([rSh[0] + 60, rSh[1] + 10], [rSh[0] + 130, rSh[1] - 10]);
      break;
    case 'crouch':
      armL.push([lSh[0] - 40, lSh[1] + 50], [lSh[0] - 30, lSh[1] + 110]);
      armR.push([rSh[0] + 50, rSh[1] + 30], [rSh[0] + 90, rSh[1] + 70]);
      break;
    default:
      armL.push([lSh[0] - 18, lSh[1] + 70], [lSh[0] - 22, lSh[1] + 130]);
      armR.push([rSh[0] + 18, rSh[1] + 70], [rSh[0] + 22, rSh[1] + 130]);
  }
  limb(ctx, armL, armW);
  limb(ctx, armR, armW);
  hands.push(armL[2], armR[2]);
  for (const h of hands) {
    ctx.beginPath();
    ctx.arc(h[0], h[1], armW * 0.75, 0, Math.PI * 2);
    ctx.fill();
  }

  // head
  const hr = 24 * (art.build === 'hulk' ? 0.85 : 1);
  const hc: P = [neck[0] + lean * 20, neck[1] - hr - 4];
  ctx.beginPath();
  switch (art.head) {
    case 'hood':
      ctx.moveTo(hc[0] - hr * 1.3, hc[1] + hr * 1.2);
      ctx.quadraticCurveTo(hc[0] - hr * 1.4, hc[1] - hr * 1.5, hc[0] + hr * 0.2, hc[1] - hr * 1.9);
      ctx.quadraticCurveTo(hc[0] + hr * 1.5, hc[1] - hr * 1.2, hc[0] + hr * 1.3, hc[1] + hr * 1.2);
      break;
    case 'beak':
      ctx.arc(hc[0], hc[1], hr, 0, Math.PI * 2);
      ctx.moveTo(hc[0] + hr * 0.6, hc[1] - 4);
      ctx.lineTo(hc[0] + hr * 2.0, hc[1] + 8);
      ctx.lineTo(hc[0] + hr * 0.5, hc[1] + 12);
      ctx.moveTo(hc[0] - hr, hc[1] - hr * 0.6);
      ctx.lineTo(hc[0] - hr * 1.9, hc[1] - hr * 1.6);
      ctx.lineTo(hc[0] - hr * 0.2, hc[1] - hr);
      break;
    case 'helm':
      roundRect(ctx, hc[0] - hr * 1.05, hc[1] - hr * 1.15, hr * 2.1, hr * 2.3, hr * 0.5);
      ctx.moveTo(hc[0] - 4, hc[1] - hr * 1.15);
      ctx.lineTo(hc[0], hc[1] - hr * 1.9);
      ctx.lineTo(hc[0] + 4, hc[1] - hr * 1.15);
      break;
    case 'crest':
      ctx.arc(hc[0], hc[1], hr, 0, Math.PI * 2);
      ctx.moveTo(hc[0] - hr * 0.8, hc[1] - hr * 0.6);
      ctx.lineTo(hc[0] - hr * 1.6, hc[1] - hr * 2.3);
      ctx.lineTo(hc[0] - hr * 0.1, hc[1] - hr);
      ctx.lineTo(hc[0] + hr * 1.6, hc[1] - hr * 2.3);
      ctx.lineTo(hc[0] + hr * 0.8, hc[1] - hr * 0.6);
      break;
    case 'horns':
      ctx.arc(hc[0], hc[1], hr, 0, Math.PI * 2);
      ctx.moveTo(hc[0] - hr * 0.7, hc[1] - hr * 0.7);
      ctx.quadraticCurveTo(hc[0] - hr * 2.4, hc[1] - hr * 1.2, hc[0] - hr * 1.6, hc[1] - hr * 2.6);
      ctx.quadraticCurveTo(hc[0] - hr * 1.2, hc[1] - hr * 1.4, hc[0] - hr * 0.2, hc[1] - hr);
      ctx.moveTo(hc[0] + hr * 0.7, hc[1] - hr * 0.7);
      ctx.quadraticCurveTo(hc[0] + hr * 2.4, hc[1] - hr * 1.2, hc[0] + hr * 1.6, hc[1] - hr * 2.6);
      ctx.quadraticCurveTo(hc[0] + hr * 1.2, hc[1] - hr * 1.4, hc[0] + hr * 0.2, hc[1] - hr);
      break;
    case 'drone':
      ctx.ellipse(hc[0], hc[1], hr * 1.5, hr * 0.9, 0, 0, Math.PI * 2);
      ctx.moveTo(hc[0] - hr * 2.4, hc[1] - 2);
      ctx.lineTo(hc[0] + hr * 2.4, hc[1] - 2);
      ctx.lineTo(hc[0] + hr * 2.4, hc[1] + 4);
      ctx.lineTo(hc[0] - hr * 2.4, hc[1] + 4);
      break;
    default:
      ctx.arc(hc[0], hc[1], hr, 0, Math.PI * 2);
  }
  ctx.fill();

  // cel shading: shadow on the right of the figure, highlight on the left
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(20,17,15,0.28)';
  ctx.beginPath();
  ctx.moveTo(neck[0] + 6, 0); ctx.lineTo(460, 0); ctx.lineTo(460, 360); ctx.lineTo(hip[0] + 18, 360);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(0, 0, lSh[0] + 10, 360);
  ctx.restore();

  // halo / eyes / visor
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffe14d';
  if (art.head === 'halo') {
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(hc[0], hc[1] - hr * 1.3, hr * 1.4, hr * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // domino mask band behind the eyes
  if (art.head === 'mask' || art.head === 'crest' || art.head === 'beak') {
    ctx.fillStyle = INK;
    roundRect(ctx, hc[0] - hr * 0.85 + lean * 10, hc[1] - 8, hr * 1.7, 12, 6);
    ctx.fill();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  if (art.head === 'visor' || art.head === 'helm' || art.head === 'drone') {
    ctx.fillStyle = pal.villain ? '#ff3d3d' : '#7fe6ff';
    ctx.fillRect(hc[0] - hr * 0.8, hc[1] - 5, hr * 1.6 + (art.head === 'drone' ? hr : 0), 8);
    ctx.strokeRect(hc[0] - hr * 0.8, hc[1] - 5, hr * 1.6 + (art.head === 'drone' ? hr : 0), 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(hc[0] - hr * 0.5, hc[1] - 3, hr * 0.5, 3);
  } else {
    ctx.fillStyle = pal.villain ? '#ff3d3d' : '#ffffff';
    ctx.beginPath();
    ctx.ellipse(hc[0] - hr * 0.38 + lean * 10, hc[1] - 2, 6, 3.5, -0.2, 0, Math.PI * 2);
    ctx.ellipse(hc[0] + hr * 0.38 + lean * 10, hc[1] - 2, 6, 3.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // chest emblem: yellow diamond with ink outline
  const sx = (lSh[0] + rSh[0]) / 2;
  const sy = lSh[1] + 34;
  ctx.fillStyle = pal.villain ? '#ff3d3d' : '#ffe14d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 16); ctx.lineTo(sx + 14, sy); ctx.lineTo(sx, sy + 16); ctx.lineTo(sx - 14, sy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // comic energy bursts at the hands
  if (art.pose === 'cast' || art.pose === 'fist') {
    for (const h of art.pose === 'cast' ? hands : [hands[1]]) {
      ctx.beginPath();
      for (let i = 0; i < 16; i += 1) {
        const a = (i * Math.PI) / 8;
        const rr = i % 2 ? 18 : 40;
        ctx.lineTo(h[0] + Math.cos(a) * rr, h[1] + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = '#fff36b';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(h[0], h[1], 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // compose: glow rim, then silhouette
  target.save();
  const w = cv.width * scale;
  const h = cv.height * scale;
  const dx = cx - w / 2;
  const dy = baseY - h;
  // ink outline: the silhouette in black, stamped around the figure
  const mask = document.createElement('canvas');
  mask.width = cv.width;
  mask.height = cv.height;
  const mx = mask.getContext('2d')!;
  mx.drawImage(cv, 0, 0);
  mx.globalCompositeOperation = 'source-in';
  mx.fillStyle = INK;
  mx.fillRect(0, 0, mask.width, mask.height);
  const o = 4.5;
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    target.drawImage(mask, dx + Math.cos(a) * o, dy + Math.sin(a) * o, w, h);
  }
  target.restore();
  target.drawImage(cv, dx, dy, w, h);

  // speed lines for lunge
  if (art.pose === 'lunge') {
    target.save();
    target.strokeStyle = 'rgba(20,17,15,0.55)';
    for (let i = 0; i < 9; i += 1) {
      const yy = dy + h * (0.2 + i * 0.07);
      target.lineWidth = 1 + (i % 3);
      target.beginPath();
      target.moveTo(dx - 20, yy);
      target.lineTo(dx + w * 0.3, yy);
      target.stroke();
    }
    target.restore();
  }
}

function halftone(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = color;
  for (let yy = y; yy < y + h; yy += 6) {
    for (let xx = x + ((yy / 6) % 2) * 3; xx < x + w; xx += 6) {
      const t = (yy - y) / h;
      const r = 1.6 * t * t;
      if (r < 0.2) continue;
      ctx.beginPath();
      ctx.arc(xx, yy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ---------------- icons ----------------

export function drawFactionGlyph(ctx: Ctx, f: Faction | 'villain', x: number, y: number, r: number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = r * 0.14;
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineWidth = r * 0.14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const s = r * 0.5;
  switch (f) {
    case 'strength': // fist-block
      ctx.fillRect(-s * 0.8, -s * 0.6, s * 1.6, s * 1.1);
      ctx.fillRect(-s * 0.8, s * 0.6, s * 0.7, s * 0.4);
      break;
    case 'tech': // chip
      ctx.strokeRect(-s * 0.6, -s * 0.6, s * 1.2, s * 1.2);
      for (let i = -1; i <= 1; i += 1) {
        ctx.moveTo(i * s * 0.4, -s * 0.6); ctx.lineTo(i * s * 0.4, -s);
        ctx.moveTo(i * s * 0.4, s * 0.6); ctx.lineTo(i * s * 0.4, s);
      }
      ctx.stroke();
      break;
    case 'instinct': // eye star
      for (let i = 0; i < 8; i += 1) {
        const a = (i * Math.PI) / 4;
        const rr = i % 2 ? s * 0.45 : s;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      break;
    case 'covert': // crescent
      ctx.arc(0, 0, s, 0.6, Math.PI * 2 - 0.6);
      ctx.arc(s * 0.45, 0, s * 0.75, Math.PI * 2 - 0.9, 0.9, true);
      ctx.fill();
      break;
    case 'ranged': // bolt chevrons
      ctx.moveTo(-s * 0.8, -s * 0.7); ctx.lineTo(0, 0); ctx.lineTo(-s * 0.8, s * 0.7);
      ctx.moveTo(0, -s * 0.7); ctx.lineTo(s * 0.8, 0); ctx.lineTo(0, s * 0.7);
      ctx.stroke();
      break;
    case 'villain': // fang
      ctx.moveTo(-s, -s * 0.6); ctx.lineTo(-s * 0.3, s); ctx.lineTo(0, -s * 0.2); ctx.lineTo(s * 0.3, s); ctx.lineTo(s, -s * 0.6);
      ctx.closePath();
      ctx.fill();
      break;
    default: // basic: shield
      ctx.moveTo(0, -s); ctx.lineTo(s * 0.8, -s * 0.5); ctx.lineTo(s * 0.6, s * 0.4); ctx.lineTo(0, s); ctx.lineTo(-s * 0.6, s * 0.4); ctx.lineTo(-s * 0.8, -s * 0.5);
      ctx.closePath();
      ctx.stroke();
  }
  ctx.restore();
}

function badge(ctx: Ctx, x: number, y: number, r: number, fill: string, ring: string, label: string, kind: 'atk' | 'rec' | 'cost' | 'str' | 'vp'): void {
  ctx.save();
  void ring;
  ctx.fillStyle = fill;
  ctx.beginPath();
  if (kind === 'atk' || kind === 'str') {
    // angular shard
    ctx.moveTo(x, y - r); ctx.lineTo(x + r, y - r * 0.2); ctx.lineTo(x + r * 0.6, y + r); ctx.lineTo(x - r * 0.6, y + r); ctx.lineTo(x - r, y - r * 0.2);
  } else if (kind === 'rec') {
    for (let i = 0; i < 10; i += 1) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.62 : r * 1.05;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
  } else {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.3, y - r * 0.4, r * 0.28, r * 0.14, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `${r * (label.length > 2 ? 0.95 : 1.25)}px ${TITLE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 7;
  ctx.strokeStyle = INK;
  ctx.strokeText(label, x, y + r * 0.08);
  ctx.fillText(label, x, y + r * 0.08);
  ctx.restore();
}

// ---------------- text ----------------

function wrapLines(ctx: Ctx, text: string, maxW: number, size: number): string[][] {
  ctx.font = `600 ${size}px ${BODY}`;
  ctx.textBaseline = 'top';
  const tokens = text.split(/(\s+)/).filter((t) => t.length);
  const lines: string[][] = [[]];
  let lineW = 0;
  const measure = (t: string) => {
    const m = /^\[(\w+)\](.*)$/.exec(t);
    if (m) {
      const label = TOKEN_INFO[m[1]]?.label ?? m[1];
      ctx.font = `800 ${size * 0.82}px ${HEAD}`;
      const w = ctx.measureText(label.toUpperCase()).width + 14;
      ctx.font = `600 ${size}px ${BODY}`;
      return w + ctx.measureText(m[2]).width;
    }
    return ctx.measureText(t).width;
  };
  for (const t of tokens) {
    const w = measure(t);
    if (/^\s+$/.test(t)) {
      if (lineW > 0) { lines[lines.length - 1].push(' '); lineW += w; }
      continue;
    }
    if (lineW + w > maxW && lineW > 0) {
      lines.push([]);
      lineW = 0;
    }
    lines[lines.length - 1].push(t);
    lineW += w;
  }
  return lines;
}

/** Draw rules text, shrinking the font until it fits the box (maxLines at the base size). */
function richText(ctx: Ctx, text: string, x: number, y: number, maxW: number, size: number, maxLines = 5): void {
  const budget = maxLines * size * 1.18;
  let sz = size;
  while (sz > 14 && wrapLines(ctx, text, maxW, sz).length * sz * 1.18 > budget) sz -= 1;
  drawRich(ctx, text, x, y, maxW, sz, Math.max(maxLines, Math.floor(budget / (sz * 1.18))));
}

function drawRich(ctx: Ctx, text: string, x: number, y: number, maxW: number, size: number, maxLines: number): void {
  const lines = wrapLines(ctx, text, maxW, size);
  const lh = size * 1.18;
  lines.slice(0, maxLines).forEach((line, li) => {
    let cx = x;
    const ly = y + li * lh;
    for (const t of line) {
      const m = /^\[(\w+)\](.*)$/.exec(t);
      if (m) {
        const info = TOKEN_INFO[m[1]];
        const label = (info?.label ?? m[1]).toUpperCase();
        ctx.font = `800 ${size * 0.82}px ${HEAD}`;
        const w = ctx.measureText(label).width + 12;
        ctx.fillStyle = info?.color ?? '#fff';
        roundRect(ctx, cx, ly + 1, w, size * 1.02, 5);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.fillText(label, cx + 6, ly + size * 0.12);
        cx += w + 2;
        ctx.font = `600 ${size}px ${BODY}`;
        ctx.fillStyle = INK;
        ctx.fillText(m[2], cx, ly);
        cx += ctx.measureText(m[2]).width;
      } else {
        ctx.fillStyle = INK;
        ctx.font = `600 ${size}px ${BODY}`;
        ctx.fillText(t, cx, ly);
        cx += ctx.measureText(t).width;
      }
    }
  });
}

function fitFont(ctx: Ctx, text: string, weight: number, family: string, start: number, maxW: number): number {
  let s = start;
  for (; s > 10; s -= 1) {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(text).width <= maxW) break;
  }
  return s;
}

// ---------------- dedicated card art ----------------

/** Painted art lives in src/assets/art/<card id>.webp; cards without a file keep the procedural art. */
const ART_URLS = import.meta.glob('../assets/art/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const artImages = new Map<string, HTMLImageElement>();


/**
 * Load the painted art in the background. Cards draw with procedural art until their file arrives;
 * each arrival redraws that card's texture (batched), so the game never waits on ~27 MB of images.
 */
export async function loadCardArt(): Promise<void> {
  const entries = Object.entries(ART_URLS).sort(([a], [b]) => Number(b.endsWith('/card_back.webp')) - Number(a.endsWith('/card_back.webp')));
  await Promise.all(entries.map(async ([path, url]) => {
    const id = path.slice(path.lastIndexOf('/') + 1, -'.webp'.length);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
      artImages.set(id, img);
      queueArtRefresh(id);
    } catch {
      /* missing or broken file: keep the procedural art */
    }
  }));
}

const pendingArt = new Set<string>();
let artFlushTimer = 0;
function queueArtRefresh(id: string): void {
  pendingArt.add(id);
  if (!artFlushTimer) artFlushTimer = window.setTimeout(flushArtRefresh, 250);
}
function flushArtRefresh(): void {
  artFlushTimer = 0;
  for (const id of pendingArt) {
    if (id === 'card_back') {
      if (backTex) { backTex.image = toTex(drawCardBack()).image; backTex.needsUpdate = true; }
      continue;
    }
    const def = defCache.get(id);
    if (!def) continue;
    const fresh = drawCard(def);
    canvasCache.set(id, fresh);
    urlCache.delete(id);
    const t = texCache.get(id);
    if (t) { t.image = toTex(fresh).image; t.needsUpdate = true; }
  }
  pendingArt.clear();
}

// ---------------- full card ----------------

export function drawCard(def: CardDef): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = ART_W;
  cv.height = ART_H;
  const ctx = cv.getContext('2d')!;
  const pal = paletteFor(def);
  const rng = createSeededRandom(def.art.seed * 977 + 13);
  const W = ART_W;
  const H = ART_H;

  // body
  roundRect(ctx, 0, 0, W, H, 34);
  ctx.save();
  ctx.clip();
  // flat class colour with Ben-Day dots
  ctx.fillStyle = pal.frame;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let yy = 0; yy < H; yy += 12) {
    for (let xx = (yy / 12) % 2 ? 6 : 0; xx < W; xx += 12) {
      ctx.beginPath(); ctx.arc(xx, yy, 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }

  // art window
  const ax = 26;
  const ay = 82;
  const aw = W - 52;
  const ah = 344;
  ctx.save();
  roundRect(ctx, ax, ay, aw, ah, 16);
  ctx.clip();
  const painted = artImages.get(def.id);
  if (painted) {
    // dedicated illustration: cover-fit into the 460x344 window
    const s = Math.max(aw / painted.naturalWidth, ah / painted.naturalHeight);
    const dw = painted.naturalWidth * s;
    const dh = painted.naturalHeight * s;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(painted, ax + (aw - dw) / 2, ay + (ah - dh) / 2, dw, dh);
  } else {
    drawSkyline(ctx, ax, ay, aw, ah, pal, rng);
    if (def.kind === 'strike' || def.kind === 'twist' || def.kind === 'wound') drawEventArt(ctx, def.kind, ax, ay, aw, ah, pal, rng);
    if (def.kind !== 'wound') {
      const scale = def.kind === 'mastermind' ? 0.98 : def.art.build === 'hulk' ? 0.88 : 0.92;
      drawFigure(ctx, ax + aw / 2, ay + ah + 6, scale, def.art, pal);
    }
    halftone(ctx, ax, ay, aw, ah, 'rgba(20,17,15,0.10)');
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  roundRect(ctx, ax, ay, aw, ah, 16);
  ctx.stroke();

  // title plate: white caption box with an offset ink shadow
  ctx.fillStyle = INK;
  roundRect(ctx, 22, 18, W - 36, 62, 12);
  ctx.fill();
  ctx.fillStyle = PAPER;
  roundRect(ctx, 16, 12, W - 36, 62, 12);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();

  const name = def.name.toUpperCase();
  const hasCost = def.kind === 'hero';
  const titleMaxW = W - (hasCost ? 190 : 120);
  const ts = fitFont(ctx, name, 400, TITLE, 38, titleMaxW);
  ctx.font = `400 ${ts}px ${TITLE}`;
  ctx.fillStyle = INK;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(name, 82, def.kind === 'hero' || def.kind === 'villain' ? 36 : 44);
  const sub = def.kind === 'hero' ? def.hero : def.kind === 'villain' ? def.group : kindLabel(def.kind);
  ctx.font = `700 18px ${BODY}`;
  ctx.fillStyle = shade(pal.frame, -0.45);
  if (def.kind === 'hero' || def.kind === 'villain') ctx.fillText(sub.toUpperCase(), 82, 63);

  drawFactionGlyph(ctx, def.kind === 'hero' ? def.faction : 'villain', 50, 45, 26, pal.frame);

  // text panel
  const py = ay + ah + 14;
  const ph = H - py - 22;
  ctx.fillStyle = '#fff6c8';
  roundRect(ctx, 26, py, W - 52, ph, 12);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.stroke();

  const textX = def.kind === 'hero' ? 44 : 44;
  const textW = W - 88 - (def.kind === 'hero' || def.kind === 'villain' ? 0 : 0);
  if (def.kind !== 'hero' && def.kind !== 'villain' && def.kind !== 'mastermind') {
    ctx.font = `400 30px ${TITLE}`;
    ctx.fillStyle = shade(pal.frame, -0.4);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(kindLabel(def.kind).toUpperCase(), textX, py + 14);
    richText(ctx, def.text, textX, py + 52, textW, 27, 6);
  } else {
    const body = def.text || (def.kind === 'hero' && def.faction === 'basic' ? 'A steady hand on the street. Thin these out as your squad grows.' : '');
    richText(ctx, body, textX, py + 16, textW - (def.kind === 'villain' || def.kind === 'mastermind' ? 96 : 0), 30, def.kind === 'hero' ? 4 : def.kind === 'mastermind' ? Math.floor((ph - 28) / (30 * 1.18)) : 5);
  }

  // badges
  if (def.kind === 'hero') {
    badge(ctx, W - 62, 45, 33, '#ffd23d', '#ffe9a0', String(def.cost), 'cost');
    let bx = 70;
    if (def.atk || def.atkPlus) {
      badge(ctx, bx, H - 70, 44, '#ff3d3d', '#ff9a9a', `${def.atk}${def.atkPlus ? '+' : ''}`, 'atk');
      bx += 104;
    }
    if (def.rec || def.recPlus) badge(ctx, bx, H - 70, 44, '#ffc23d', '#ffe9a0', `${def.rec}${def.recPlus ? '+' : ''}`, 'rec');
  } else if (def.kind === 'villain') {
    badge(ctx, W - 74, H - 74, 48, '#ff2d55', '#ff9ab0', String(def.strength), 'str');
    badge(ctx, W - 62, 45, 24, '#8a6dff', '#d0c0ff', String(def.vp), 'vp');
  } else if (def.kind === 'mastermind') {
    badge(ctx, W - 74, H - 74, 50, '#ff2d55', '#ffcc4d', String(def.strength), 'str');
  } else if (def.kind === 'bystander' || def.kind === 'tactic') {
    badge(ctx, W - 62, 45, 24, '#8a6dff', '#d0c0ff', String(def.vp ?? 0), 'vp');
  }

  ctx.restore();

  // outer frame: heavy ink border with a white inner keyline
  ctx.save();
  roundRect(ctx, 6, 6, W - 12, H - 12, 28);
  ctx.lineWidth = 12;
  ctx.strokeStyle = INK;
  ctx.stroke();
  roundRect(ctx, 14, 14, W - 28, H - 28, 22);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.stroke();
  ctx.restore();
  return cv;
}

function kindLabel(kind: CardDef['kind']): string {
  return { hero: 'Hero', villain: 'Villain', bystander: 'Bystander', wound: 'Wound', strike: 'Master Strike', twist: 'Scheme Twist', tactic: 'Mastermind Tactic', mastermind: 'Mastermind', scheme: 'Scheme' }[kind];
}

function drawEventArt(ctx: Ctx, kind: string, x: number, y: number, w: number, h: number, pal: Palette, rng: () => number): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (kind === 'strike') {
    // inked lightning bolts in yellow and red
    for (let b = 0; b < 3; b += 1) {
      const pts: [number, number][] = [];
      let px = x + w * (0.25 + rng() * 0.5);
      let py = y;
      pts.push([px, py]);
      while (py < y + h) { px += (rng() - 0.5) * 70; py += 24 + rng() * 30; pts.push([px, py]); }
      for (const [lw, col] of [[16 - b * 3, INK], [9 - b * 2, b ? '#ff3d3d' : '#fff36b']] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        pts.forEach(([a, c], i) => (i ? ctx.lineTo(a, c) : ctx.moveTo(a, c)));
        ctx.stroke();
      }
    }
  } else if (kind === 'twist') {
    const cx = x + w / 2;
    const cy = y + h * 0.4;
    for (let i = 0; i < 26; i += 1) {
      ctx.strokeStyle = i % 2 ? '#b46bff' : '#fff36b';
      ctx.lineWidth = 7;
      ctx.beginPath();
      const r = 16 + i * 8;
      ctx.arc(cx, cy, r, i * 0.5, i * 0.5 + 1.8);
      ctx.stroke();
    }
  } else if (kind === 'wound') {
    // jagged red crack with a white starburst
    const cx = x + w / 2;
    const cy = y + h * 0.45;
    ctx.beginPath();
    for (let i = 0; i < 24; i += 1) {
      const a = (i * Math.PI) / 12;
      const rr = i % 2 ? 60 : 130;
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.stroke();
    const crack: [number, number][] = [[cx - 20, y + 10], [cx + 10, cy - 50], [cx - 25, cy - 10], [cx + 20, cy + 30], [cx - 5, y + h - 10]];
    for (const [lw, col] of [[26, INK], [16, '#ff2d2d']] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      crack.forEach(([a, c], i) => (i ? ctx.lineTo(a, c) : ctx.moveTo(a, c)));
      ctx.stroke();
    }
  }
  void pal;
  ctx.restore();
}

export function drawCardBack(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = ART_W;
  cv.height = ART_H;
  const ctx = cv.getContext('2d')!;
  roundRect(ctx, 0, 0, ART_W, ART_H, 34);
  ctx.clip();
  const painted = artImages.get('card_back');
  if (painted) {
    ctx.drawImage(painted, 0, 0, ART_W, ART_H);
    ctx.lineWidth = 14;
    ctx.strokeStyle = INK;
    roundRect(ctx, 6, 6, ART_W - 12, ART_H - 12, 28);
    ctx.stroke();
    return cv;
  }
  const cx = ART_W / 2;
  const cy = ART_H / 2;
  // sunburst of alternating red and yellow rays
  ctx.fillStyle = '#ffd23d';
  ctx.fillRect(0, 0, ART_W, ART_H);
  ctx.fillStyle = '#ff4a3d';
  for (let i = 0; i < 24; i += 2) {
    const a0 = (i / 24) * Math.PI * 2;
    const a1 = ((i + 1) / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a0) * 900, cy + Math.sin(a0) * 900);
    ctx.lineTo(cx + Math.cos(a1) * 900, cy + Math.sin(a1) * 900);
    ctx.closePath();
    ctx.fill();
  }
  // Ben-Day dots
  ctx.fillStyle = 'rgba(20,17,15,0.14)';
  for (let y = 0; y < ART_H; y += 14) {
    for (let x = (y / 14) % 2 ? 7 : 0; x < ART_W; x += 14) {
      const d = Math.hypot(x - cx, y - cy) / 440;
      ctx.beginPath(); ctx.arc(x, y, 1 + d * 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // emblem: blue diamond with a white eye of light
  ctx.save();
  ctx.translate(cx, cy - 20);
  ctx.lineJoin = 'round';
  const diamond = () => { ctx.beginPath(); ctx.moveTo(0, -170); ctx.lineTo(135, -30); ctx.lineTo(0, 170); ctx.lineTo(-135, -30); ctx.closePath(); };
  ctx.translate(10, 10);
  diamond(); ctx.fillStyle = INK; ctx.fill();
  ctx.translate(-10, -10);
  diamond(); ctx.fillStyle = '#2a6bff'; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = INK; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -20, 80, 44, 0, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 7; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -20, 26, 0, Math.PI * 2); ctx.fillStyle = '#ffd23d'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(-8, -28, 8, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.restore();
  // title lettering
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `400 74px ${TITLE}`;
  ctx.lineJoin = 'round';
  ctx.fillStyle = INK;
  ctx.fillText('NEON VIGIL', cx + 5, ART_H - 120 + 5);
  ctx.lineWidth = 12;
  ctx.strokeStyle = INK;
  ctx.strokeText('NEON VIGIL', cx, ART_H - 120);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('NEON VIGIL', cx, ART_H - 120);
  ctx.lineWidth = 14;
  ctx.strokeStyle = INK;
  roundRect(ctx, 6, 6, ART_W - 12, ART_H - 12, 28);
  ctx.stroke();
  return cv;
}

// ---------------- texture cache ----------------

const texCache = new Map<string, THREE.CanvasTexture>();
const urlCache = new Map<string, string>();
let backTex: THREE.CanvasTexture | null = null;
let maxAniso = 4;

export function setMaxAnisotropy(n: number): void {
  maxAniso = n;
}

let texScale = 1;
/** Mobile tier uploads card art at reduced resolution to save GPU memory. */
export function setCardTextureScale(scale: number): void {
  texScale = scale;
}

function toTex(src: HTMLCanvasElement): THREE.CanvasTexture {
  let cv = src;
  if (texScale < 1) {
    cv = document.createElement('canvas');
    cv.width = Math.round(src.width * texScale);
    cv.height = Math.round(src.height * texScale);
    const x = cv.getContext('2d')!;
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, cv.width, cv.height);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, maxAniso);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

const canvasCache = new Map<string, HTMLCanvasElement>();
const defCache = new Map<string, CardDef>();
function canvasFor(def: CardDef): HTMLCanvasElement {
  let cv = canvasCache.get(def.id);
  if (!cv) {
    cv = drawCard(def);
    canvasCache.set(def.id, cv);
    defCache.set(def.id, def);
  }
  return cv;
}

/** Redraw every card drawn before the web fonts finished loading. */
export function refreshCardTextures(): void {
  for (const [id, def] of defCache) {
    const fresh = drawCard(def);
    canvasCache.set(id, fresh);
    const t = texCache.get(id);
    if (t) { t.image = toTex(fresh).image; t.needsUpdate = true; }
  }
  urlCache.clear();
  if (backTex) { backTex.image = toTex(drawCardBack()).image; backTex.needsUpdate = true; }
}

export function cardTexture(def: CardDef): THREE.CanvasTexture {
  let t = texCache.get(def.id);
  if (!t) {
    t = toTex(canvasFor(def));
    texCache.set(def.id, t);
  }
  return t;
}

export function cardImageURL(def: CardDef): string {
  let u = urlCache.get(def.id);
  if (!u) {
    u = canvasFor(def).toDataURL('image/webp', 0.86);
    urlCache.set(def.id, u);
  }
  return u;
}

export function backTexture(): THREE.CanvasTexture {
  if (!backTex) backTex = toTex(drawCardBack());
  return backTex;
}

export async function loadFonts(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load(`400 32px "Bangers"`),
      document.fonts.load(`400 32px "VigilDigits"`, '0123456789'),
      document.fonts.load(`800 32px "Oxanium"`),
      document.fonts.load(`700 32px "Oxanium"`),
      document.fonts.load(`600 24px "Barlow Semi Condensed"`),
    ]);
  } catch {
    /* fall back to system fonts */
  }
}
