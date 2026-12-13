import * as THREE from 'three';
import { FACTION_INFO, TOKEN_INFO, type ArtSpec, type CardDef, type Faction } from '../game/cards';
import { createSeededRandom } from '../utils/random';

export const ART_W = 512;
export const ART_H = 716;
const HEAD = '"Oxanium", "Segoe UI", sans-serif';
const BODY = '"Barlow Semi Condensed", "Segoe UI", sans-serif';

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
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, pal.sky1);
  sky.addColorStop(0.62, hexA(pal.sky2, 0.55));
  sky.addColorStop(1, hexA(pal.sky2, 0.9));
  ctx.fillStyle = '#05060a';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);

  // light shafts
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i += 1) {
    const cx = x + rng() * w;
    const g = ctx.createLinearGradient(cx, y, cx + 40, y + h);
    g.addColorStop(0, hexA(pal.accent, 0.0));
    g.addColorStop(0.5, hexA(pal.accent, 0.08));
    g.addColorStop(1, hexA(pal.accent, 0.0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - 10, y);
    ctx.lineTo(cx + 20, y);
    ctx.lineTo(cx + 120 * (rng() - 0.3), y + h);
    ctx.lineTo(cx - 80 * rng(), y + h);
    ctx.fill();
  }
  ctx.restore();

  // moon / halo disk
  const mx = x + w * (0.25 + rng() * 0.5);
  const my = y + h * (0.18 + rng() * 0.15);
  const halo = ctx.createRadialGradient(mx, my, 4, mx, my, 120);
  halo.addColorStop(0, hexA(pal.accent, 0.75));
  halo.addColorStop(0.2, hexA(pal.accent, 0.25));
  halo.addColorStop(1, hexA(pal.accent, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(x, y, w, h);

  // three skyline layers
  for (let layer = 0; layer < 3; layer += 1) {
    const base = y + h * (0.55 + layer * 0.12);
    const shade = [0.55, 0.35, 0.15][layer];
    ctx.fillStyle = `rgba(${8 + layer * 2},${8 + layer * 2},${16 + layer * 3},${0.6 + layer * 0.2})`;
    let bx = x - 10;
    while (bx < x + w + 10) {
      const bw = 18 + rng() * (36 - layer * 6);
      const bh = (40 + rng() * 140) * (1 - layer * 0.25);
      ctx.fillRect(bx, base - bh, bw, y + h - (base - bh));
      if (rng() > 0.6) ctx.fillRect(bx + bw / 2 - 1, base - bh - 18 * rng() - 6, 2, 24);
      // windows
      ctx.save();
      for (let wy = base - bh + 6; wy < y + h; wy += 7) {
        for (let wx = bx + 3; wx < bx + bw - 3; wx += 6) {
          if (rng() > 0.78) {
            ctx.fillStyle = rng() > 0.85 ? hexA(pal.accent, 0.9 * shade + 0.1) : `rgba(255,220,160,${0.5 * shade})`;
            ctx.fillRect(wx, wy, 2.5, 3);
          }
        }
      }
      ctx.restore();
      bx += bw + rng() * 4;
    }
  }

  // rain streaks
  ctx.strokeStyle = 'rgba(200,220,255,0.10)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 70; i += 1) {
    const rx = x + rng() * w;
    const ry = y + rng() * h;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 4, ry + 16);
    ctx.stroke();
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

  ctx.fillStyle = '#07080d';
  ctx.strokeStyle = '#07080d';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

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

  // halo / eyes / visor (accent emissive details)
  ctx.save();
  ctx.shadowColor = pal.accent;
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = pal.accent;
  if (art.head === 'halo') {
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(hc[0], hc[1] - hr * 1.3, hr * 1.4, hr * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (art.head === 'visor' || art.head === 'helm' || art.head === 'drone') {
    ctx.fillStyle = pal.accent;
    ctx.fillRect(hc[0] - hr * 0.8, hc[1] - 5, hr * 1.6 + (art.head === 'drone' ? hr : 0), 7);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(hc[0] - hr * 0.5, hc[1] - 3, hr, 3);
  } else {
    ctx.fillStyle = pal.villain ? '#ff2d2d' : '#ffffff';
    ctx.beginPath();
    ctx.ellipse(hc[0] - hr * 0.38 + lean * 10, hc[1] - 2, 5, 2.5, -0.2, 0, Math.PI * 2);
    ctx.ellipse(hc[0] + hr * 0.38 + lean * 10, hc[1] - 2, 5, 2.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // chest sigil
  ctx.lineWidth = 3;
  ctx.beginPath();
  const sx = (lSh[0] + rSh[0]) / 2;
  const sy = lSh[1] + 34;
  ctx.moveTo(sx - 14, sy - 8);
  ctx.lineTo(sx, sy + 12);
  ctx.lineTo(sx + 14, sy - 8);
  ctx.stroke();
  // energy at hands
  if (art.pose === 'cast' || art.pose === 'fist') {
    ctx.globalCompositeOperation = 'lighter';
    for (const h of art.pose === 'cast' ? hands : [hands[1]]) {
      const g = ctx.createRadialGradient(h[0], h[1], 2, h[0], h[1], 46);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.3, hexA(pal.accent, 0.8));
      g.addColorStop(1, hexA(pal.accent, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(h[0], h[1], 46, 0, Math.PI * 2);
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
  target.shadowColor = pal.glow;
  target.shadowBlur = 26;
  target.drawImage(cv, dx, dy, w, h);
  target.shadowBlur = 8;
  target.shadowColor = '#ffffff';
  target.globalAlpha = 0.6;
  target.drawImage(cv, dx, dy, w, h);
  target.restore();
  target.drawImage(cv, dx, dy, w, h);

  // speed lines for lunge
  if (art.pose === 'lunge') {
    target.save();
    target.globalCompositeOperation = 'lighter';
    target.strokeStyle = hexA(pal.accent, 0.35);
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
  ctx.fillStyle = '#0a0c12';
  ctx.strokeStyle = color;
  ctx.lineWidth = r * 0.12;
  ctx.shadowColor = color;
  ctx.shadowBlur = r * 0.6;
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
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
  ctx.shadowColor = ring;
  ctx.shadowBlur = 14;
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.15, fill);
  g.addColorStop(1, '#0a0a10');
  ctx.fillStyle = g;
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
  ctx.lineWidth = 3;
  ctx.strokeStyle = ring;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${r * (label.length > 2 ? 0.8 : 1.05)}px ${HEAD}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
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
        ctx.fillStyle = '#05060a';
        ctx.fillText(label, cx + 6, ly + size * 0.12);
        cx += w + 2;
        ctx.font = `600 ${size}px ${BODY}`;
        ctx.fillStyle = '#e8ecf4';
        ctx.fillText(m[2], cx, ly);
        cx += ctx.measureText(m[2]).width;
      } else {
        ctx.fillStyle = '#e8ecf4';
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
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1c2130');
  bg.addColorStop(0.5, '#0b0e16');
  bg.addColorStop(1, '#151a26');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // brushed metal noise
  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = `rgba(255,255,255,${rng() * 0.035})`;
    ctx.fillRect(rng() * W, rng() * H, rng() * 60, 1);
  }

  // art window
  const ax = 26;
  const ay = 82;
  const aw = W - 52;
  const ah = 344;
  ctx.save();
  roundRect(ctx, ax, ay, aw, ah, 16);
  ctx.clip();
  drawSkyline(ctx, ax, ay, aw, ah, pal, rng);
  if (def.kind === 'strike' || def.kind === 'twist' || def.kind === 'wound') drawEventArt(ctx, def.kind, ax, ay, aw, ah, pal, rng);
  if (def.kind !== 'wound') {
    const scale = def.kind === 'mastermind' ? 1.2 : def.art.build === 'hulk' ? 1.08 : 1.1;
    drawFigure(ctx, ax + aw / 2, ay + ah + 6, scale, def.art, pal);
  }
  halftone(ctx, ax, ay, aw, ah, hexA(pal.accent, 0.22));
  const vig = ctx.createRadialGradient(ax + aw / 2, ay + ah / 2, ah * 0.3, ax + aw / 2, ay + ah / 2, ah * 0.85);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.65)');
  ctx.fillStyle = vig;
  ctx.fillRect(ax, ay, aw, ah);
  ctx.restore();
  ctx.strokeStyle = hexA(pal.frame, 0.9);
  ctx.lineWidth = 3;
  roundRect(ctx, ax, ay, aw, ah, 16);
  ctx.stroke();

  // title plate
  const tg = ctx.createLinearGradient(0, 14, 0, 76);
  tg.addColorStop(0, hexA(pal.frame, 0.35));
  tg.addColorStop(1, hexA(pal.dark, 0.9));
  ctx.fillStyle = tg;
  roundRect(ctx, 18, 14, W - 36, 62, 14);
  ctx.fill();
  ctx.strokeStyle = hexA(pal.frame, 0.7);
  ctx.lineWidth = 2;
  ctx.stroke();

  const name = def.name.toUpperCase();
  const hasCost = def.kind === 'hero';
  const titleMaxW = W - (hasCost ? 190 : 120);
  const ts = fitFont(ctx, name, 800, HEAD, 34, titleMaxW);
  ctx.font = `800 ${ts}px ${HEAD}`;
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.shadowColor = pal.glow;
  ctx.shadowBlur = 10;
  ctx.fillText(name, 82, def.kind === 'hero' || def.kind === 'villain' ? 38 : 45);
  ctx.shadowBlur = 0;
  const sub = def.kind === 'hero' ? def.hero : def.kind === 'villain' ? def.group : kindLabel(def.kind);
  ctx.font = `600 18px ${BODY}`;
  ctx.fillStyle = hexA(pal.accent, 0.95);
  if (def.kind === 'hero' || def.kind === 'villain') ctx.fillText(sub.toUpperCase(), 82, 63);

  drawFactionGlyph(ctx, def.kind === 'hero' ? def.faction : 'villain', 50, 45, 26, pal.frame);

  // text panel
  const py = ay + ah + 14;
  const ph = H - py - 22;
  ctx.fillStyle = 'rgba(6,8,14,0.82)';
  roundRect(ctx, 26, py, W - 52, ph, 14);
  ctx.fill();
  ctx.strokeStyle = hexA(pal.frame, 0.35);
  ctx.lineWidth = 2;
  ctx.stroke();
  // circuit trim
  ctx.strokeStyle = hexA(pal.frame, 0.25);
  ctx.beginPath();
  ctx.moveTo(40, py + ph - 14); ctx.lineTo(W / 2 - 40, py + ph - 14); ctx.lineTo(W / 2 - 28, py + ph - 4);
  ctx.stroke();

  const textX = def.kind === 'hero' ? 44 : 44;
  const textW = W - 88 - (def.kind === 'hero' || def.kind === 'villain' ? 0 : 0);
  if (def.kind !== 'hero' && def.kind !== 'villain' && def.kind !== 'mastermind') {
    ctx.font = `800 26px ${HEAD}`;
    ctx.fillStyle = pal.accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(kindLabel(def.kind).toUpperCase(), textX, py + 14);
    richText(ctx, def.text, textX, py + 52, textW, 27, 6);
  } else {
    const body = def.text || (def.kind === 'hero' && def.faction === 'basic' ? 'A steady hand on the street. Thin these out as your squad grows.' : '');
    richText(ctx, body, textX, py + 16, textW - (def.kind === 'villain' ? 96 : 0), 30, def.kind === 'hero' ? 4 : 5);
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

  // outer frame
  ctx.save();
  roundRect(ctx, 5, 5, W - 10, H - 10, 30);
  ctx.lineWidth = 8;
  const fg = ctx.createLinearGradient(0, 0, W, H);
  fg.addColorStop(0, pal.frame);
  fg.addColorStop(0.5, hexA(pal.frame, 0.45));
  fg.addColorStop(1, pal.frame);
  ctx.strokeStyle = fg;
  ctx.shadowColor = pal.glow;
  ctx.shadowBlur = 16;
  ctx.stroke();
  ctx.restore();
  // corner notches
  ctx.fillStyle = pal.frame;
  for (const [x, y, sx, sy] of [[14, 14, 1, 1], [W - 14, 14, -1, 1], [14, H - 14, 1, -1], [W - 14, H - 14, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + 26 * sx, y); ctx.lineTo(x, y + 26 * sy);
    ctx.fill();
  }
  return cv;
}

function kindLabel(kind: CardDef['kind']): string {
  return { hero: 'Hero', villain: 'Villain', bystander: 'Bystander', wound: 'Wound', strike: 'Master Strike', twist: 'Scheme Twist', tactic: 'Mastermind Tactic', mastermind: 'Mastermind', scheme: 'Scheme' }[kind];
}

function drawEventArt(ctx: Ctx, kind: string, x: number, y: number, w: number, h: number, pal: Palette, rng: () => number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (kind === 'strike') {
    for (let b = 0; b < 3; b += 1) {
      ctx.strokeStyle = hexA(pal.accent, 0.9);
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = 20;
      ctx.lineWidth = 4 - b;
      ctx.beginPath();
      let px = x + w * (0.3 + rng() * 0.4);
      let py = y;
      ctx.moveTo(px, py);
      while (py < y + h) {
        px += (rng() - 0.5) * 60;
        py += 20 + rng() * 30;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (kind === 'twist') {
    const cx = x + w / 2;
    const cy = y + h * 0.4;
    for (let i = 0; i < 60; i += 1) {
      ctx.strokeStyle = hexA(pal.accent, 0.08 + rng() * 0.2);
      ctx.lineWidth = 2;
      ctx.beginPath();
      const r = 20 + i * 4;
      ctx.arc(cx, cy, r, i * 0.4, i * 0.4 + 1.6);
      ctx.stroke();
    }
  } else if (kind === 'wound') {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#ff2d2d';
    ctx.shadowColor = '#ff0000';
    ctx.shadowBlur = 24;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i += 1) {
      ctx.lineWidth = 16 - i * 3;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.2 + i * 40, y + h * 0.15);
      ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.5, x + w * 0.45 + i * 50, y + h * 0.9);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawCardBack(): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = ART_W;
  cv.height = ART_H;
  const ctx = cv.getContext('2d')!;
  roundRect(ctx, 0, 0, ART_W, ART_H, 34);
  ctx.clip();
  const g = ctx.createRadialGradient(ART_W / 2, ART_H / 2, 20, ART_W / 2, ART_H / 2, ART_H * 0.7);
  g.addColorStop(0, '#1b2a4a');
  g.addColorStop(1, '#05070d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ART_W, ART_H);
  ctx.strokeStyle = 'rgba(47,224,255,0.14)';
  ctx.lineWidth = 2;
  const s = 28;
  for (let y = 0; y < ART_H + s; y += s * 0.866) {
    for (let x = 0; x < ART_W + s; x += s * 1.5) {
      const ox = (Math.round(y / (s * 0.866)) % 2) * s * 0.75;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i * Math.PI) / 3;
        ctx.lineTo(x + ox + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.save();
  ctx.translate(ART_W / 2, ART_H / 2);
  ctx.shadowColor = '#2fe0ff';
  ctx.shadowBlur = 30;
  ctx.strokeStyle = '#2fe0ff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, -150); ctx.lineTo(120, -40); ctx.lineTo(0, 150); ctx.lineTo(-120, -40);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 64px ${HEAD}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NV', 0, -10);
  ctx.font = `700 24px ${HEAD}`;
  ctx.fillStyle = '#2fe0ff';
  ctx.fillText('NEON VIGIL', 0, 200);
  ctx.restore();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#2fe0ff';
  roundRect(ctx, 5, 5, ART_W - 10, ART_H - 10, 30);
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
function canvasFor(def: CardDef): HTMLCanvasElement {
  let cv = canvasCache.get(def.id);
  if (!cv) {
    cv = drawCard(def);
    canvasCache.set(def.id, cv);
  }
  return cv;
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
      document.fonts.load(`800 32px "Oxanium"`),
      document.fonts.load(`700 32px "Oxanium"`),
      document.fonts.load(`600 24px "Barlow Semi Condensed"`),
    ]);
  } catch {
    /* fall back to system fonts */
  }
}
