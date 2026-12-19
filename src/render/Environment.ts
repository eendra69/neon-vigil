import * as THREE from 'three';
import { roundedRectGeometry } from './CardView';
import { createSeededRandom } from '../utils/random';

// Bright 1990s comic-book daytime: sunny sky, flat toon city with black ink outlines,
// a halftone "comic page" tabletop, and panel-style slots with bold borders.

const HEAD = '"VigilDigits", "Bangers", "Oxanium", "Segoe UI", sans-serif';
export const INK = '#14110f';

/** Three-step toon ramp shared by the world materials. */
let toonRamp: THREE.DataTexture | null = null;
export function toonGradient(): THREE.DataTexture {
  if (toonRamp) return toonRamp;
  const d = new Uint8Array([120, 120, 120, 255, 200, 200, 200, 255, 255, 255, 255, 255]);
  toonRamp = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  toonRamp.minFilter = toonRamp.magFilter = THREE.NearestFilter;
  toonRamp.needsUpdate = true;
  return toonRamp;
}

function tableTexture(): THREE.CanvasTexture {
  const S = 1024;
  const rng = createSeededRandom(7);
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const b = c.getContext('2d')!;
  // newsprint paper
  b.fillStyle = '#fff4d6';
  b.fillRect(0, 0, S, S);
  for (let i = 0; i < 2500; i += 1) {
    b.fillStyle = `rgba(160,120,60,${rng() * 0.05})`;
    b.fillRect(rng() * S, rng() * S, 1 + rng() * 3, 1 + rng() * 3);
  }
  // comic panels with flat colour fills and Ben-Day dots
  const fills = ['#ffe36e', '#9fd8ff', '#ffb0c8', '#b8f0a8', '#ffd0a0', '#d8c8ff'];
  const cells = 4;
  const cs = S / cells;
  for (let gy = 0; gy < cells; gy += 1) {
    for (let gx = 0; gx < cells; gx += 1) {
      const x0 = gx * cs + 10;
      const y0 = gy * cs + 10;
      const w = cs - 20;
      const col = fills[Math.floor(rng() * fills.length)];
      b.fillStyle = col;
      b.globalAlpha = 0.32;
      b.fillRect(x0, y0, w, w);
      b.globalAlpha = 1;
      // halftone dots, larger toward one corner
      b.fillStyle = 'rgba(30,20,10,0.06)';
      const step = 14;
      for (let yy = y0 + 6; yy < y0 + w; yy += step) {
        for (let xx = x0 + 6 + ((yy / step) % 2) * (step / 2); xx < x0 + w; xx += step) {
          const t = ((xx - x0) + (yy - y0)) / (2 * w);
          const r = 1 + t * 3.2;
          b.beginPath(); b.arc(xx, yy, r, 0, Math.PI * 2); b.fill();
        }
      }
      // speed lines in some panels
      if (rng() > 0.6) {
        b.strokeStyle = 'rgba(255,255,255,0.65)';
        b.lineWidth = 3;
        const cx = x0 + w / 2;
        const cy = y0 + w / 2;
        for (let k = 0; k < 18; k += 1) {
          const a = (k / 18) * Math.PI * 2;
          b.beginPath(); b.moveTo(cx + Math.cos(a) * w * 0.18, cy + Math.sin(a) * w * 0.18); b.lineTo(cx + Math.cos(a) * w * 0.7, cy + Math.sin(a) * w * 0.7); b.stroke();
        }
      }
      b.strokeStyle = 'rgba(20,17,15,0.55)';
      b.lineWidth = 5;
      b.strokeRect(x0, y0, w, w);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.6, 1.15);
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}


/** Premium play mat: deep comic-blue felt with a radial glow, fine halftone, cream inner trim and corner stars. */
function matTexture(w: number, d: number): THREE.CanvasTexture {
  const W = 2048;
  const H = Math.round(W * d / w);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const R = Math.min(W, H) * 0.06;
  const rr = (m: number, r: number) => { x.beginPath(); x.roundRect(m, m, W - 2 * m, H - 2 * m, r); };
  // base: radial glow from the centre
  const g = x.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H / 2, Math.hypot(W, H) * 0.6);
  g.addColorStop(0, '#2f5be0'); g.addColorStop(0.55, '#1d3a9c'); g.addColorStop(1, '#101f5c');
  rr(0, R); x.fillStyle = g; x.fill();
  x.save(); rr(0, R); x.clip();
  // diagonal fine halftone, denser toward the rim
  const step = 18;
  for (let yy = 0; yy < H; yy += step) {
    for (let xx = ((yy / step) % 2) * (step / 2); xx < W; xx += step) {
      const ex = Math.min(xx, W - xx) / (W / 2);
      const ey = Math.min(yy, H - yy) / (H / 2);
      const e = 1 - Math.min(ex, ey);
      const r = 1.2 + e * e * 4.2;
      x.fillStyle = `rgba(150,190,255,${0.05 + e * 0.07})`;
      x.beginPath(); x.arc(xx, yy, r, 0, Math.PI * 2); x.fill();
    }
  }
  // faint sunburst from the centre
  x.globalAlpha = 0.06;
  x.fillStyle = '#ffffff';
  for (let k = 0; k < 36; k += 2) {
    const a0 = (k / 36) * Math.PI * 2;
    const a1 = ((k + 1) / 36) * Math.PI * 2;
    x.beginPath(); x.moveTo(W / 2, H / 2);
    x.lineTo(W / 2 + Math.cos(a0) * W, H / 2 + Math.sin(a0) * W);
    x.lineTo(W / 2 + Math.cos(a1) * W, H / 2 + Math.sin(a1) * W);
    x.closePath(); x.fill();
  }
  x.globalAlpha = 1;
  x.restore();
  // trims: ink rim, gold band, cream hairline
  x.lineJoin = 'round';
  rr(10, R); x.lineWidth = 20; x.strokeStyle = '#14110f'; x.stroke();
  rr(30, R * 0.8); x.lineWidth = 10; x.strokeStyle = '#ffc93d'; x.stroke();
  rr(30, R * 0.8); x.lineWidth = 3; x.strokeStyle = '#7a4d00'; x.stroke();
  rr(56, R * 0.6); x.lineWidth = 3; x.strokeStyle = 'rgba(255,244,214,0.55)'; x.setLineDash([22, 14]); x.stroke(); x.setLineDash([]);
  // corner stars
  const star = (cx: number, cy: number, r: number) => {
    x.beginPath();
    for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rad = i % 2 ? r * 0.45 : r; x.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); }
    x.closePath(); x.fillStyle = '#ffd23d'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#14110f'; x.stroke();
  };
  const m = 30;
  for (const [sx, sy] of [[m, m], [W - m, m], [m, H - m], [W - m, H - m]]) star(sx, sy, 26);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const labelCache = new Map<string, THREE.CanvasTexture>();
const labelRedraws: (() => void)[] = [];
/** Redraw every label once web fonts have loaded (labels made earlier used a fallback font). */
export function refreshLabels(): void { for (const r of labelRedraws) r(); }
/** Comic lettering: coloured fill with a heavy black outline and an offset drop shadow. */
export function labelTexture(text: string, color: string, sub = '', cache = true): THREE.CanvasTexture {
  const key = `${text}|${color}|${sub}`;
  const hit = cache ? labelCache.get(key) : undefined;
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineJoin = 'round';
  const draw = (s: string, size: number, y: number) => {
    x.font = `${size}px ${HEAD}`;
    x.fillStyle = INK;
    x.fillText(s, 256 + 4, y + 4, 490);
    x.strokeStyle = INK;
    x.lineWidth = size * 0.22;
    x.strokeText(s, 256, y, 490);
    x.fillStyle = color;
    x.fillText(s, 256, y, 490);
  };
  const paint = () => {
    x.clearRect(0, 0, 512, 128);
    draw(text.toUpperCase(), 62, sub ? 50 : 64);
    if (sub) draw(sub.toUpperCase(), 32, 104);
  };
  paint();
  const t = new THREE.CanvasTexture(c);
  labelRedraws.push(() => { paint(); t.needsUpdate = true; });
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (cache) labelCache.set(key, t);
  return t;
}

/**
 * Comic count sticker for a deck pile: paper pill, thick ink outline, offset shadow,
 * a coloured tab with the pile's name and a big ink number. One canvas per pile, redrawn in place.
 */
export function countBadge(tab: string, color: string): { texture: THREE.CanvasTexture; set(n: number): void } {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 160;
  const x = c.getContext('2d')!;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  let value = 0;
  const pill = (px: number, py: number, w: number, h: number, r: number) => { x.beginPath(); x.roundRect(px, py, w, h, r); };
  const paint = () => {
    x.clearRect(0, 0, c.width, c.height);
    // drop shadow, then paper body with ink outline
    x.fillStyle = INK; pill(20, 26, 352, 124, 26); x.fill();
    x.fillStyle = '#fffaf0'; pill(8, 14, 352, 124, 26); x.fill();
    x.lineWidth = 10; x.strokeStyle = INK; x.stroke();
    // coloured name tab on the left
    x.save(); pill(8, 14, 352, 124, 26); x.clip();
    x.fillStyle = color; x.fillRect(8, 14, 150, 124);
    x.restore();
    x.beginPath(); x.moveTo(158, 14); x.lineTo(158, 138); x.lineWidth = 8; x.strokeStyle = INK; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = INK; x.font = `40px ${HEAD}`;
    x.fillText(tab.toUpperCase(), 83, 78, 136);
    // the count
    x.font = `104px ${HEAD}`;
    x.fillStyle = INK;
    x.fillText(String(value), 262, 84, 180);
    t.needsUpdate = true;
  };
  labelRedraws.push(paint);
  return { texture: t, set(n: number) { if (n !== value || n === 0) { value = n; paint(); } } };
}

const padVert = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `;
const padFrag = /* glsl */ `
  varying vec2 vUv; uniform vec3 uColor; uniform float uTime; uniform float uAlert; uniform float uActive;
  float sdRound(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r; }
  void main(){
    vec2 p=(vUv-0.5)*vec2(1.3,1.7);
    float d=sdRound(p, vec2(0.56,0.76), 0.06);
    float inner = step(d, 0.0);
    // panel: tinted fill, coloured border, black ink outline outside it
    float border = step(-0.035, d) * inner;
    float ink = step(0.0, d) * step(d, 0.022);
    // Ben-Day dots inside the panel
    vec2 g = fract(vUv * vec2(13.0, 17.0)) - 0.5;
    float dots = inner * (1.0 - border) * step(length(g), 0.16 + 0.06 * uActive);
    vec3 col = mix(uColor, vec3(1.0, 0.12, 0.18), uAlert * (0.6 + 0.4 * sin(uTime * 8.0)));
    vec3 c = mix(vec3(1.0), col, 0.22 + 0.25 * uActive);
    c = mix(c, col * 0.85, dots * 0.35);
    c = mix(c, col, border);
    c = mix(c, vec3(0.08, 0.07, 0.06), ink);
    float a = max(inner * (0.55 + 0.35 * uActive), ink);
    a = max(a, border);
    gl_FragColor = vec4(c, a);
  }`;

export interface Pad {
  mesh: THREE.Mesh;
  uniforms: { uColor: { value: THREE.Color }; uTime: { value: number }; uAlert: { value: number }; uActive: { value: number } };
  label: THREE.Mesh;
}

export function createPad(color: string, label: string, sub = ''): Pad {
  const uniforms = { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uAlert: { value: 0 }, uActive: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.7), new THREE.ShaderMaterial({
    vertexShader: padVert, fragmentShader: padFrag, uniforms, transparent: true, depthWrite: false,
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.005;
  const lt = labelTexture(label, color, sub);
  const lbl = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false }));
  mesh.add(lbl);
  lbl.rotation.set(0, 0, 0);
  lbl.position.set(0, -0.98, 0.001);
  return { mesh, uniforms, label: lbl };
}

/** Street-map strip under a card row: coloured avenues and blocks drawn in comic ink. */
export function stripTexture(color: string, seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const x = c.getContext('2d')!;
  const rng = createSeededRandom(seed);
  x.fillStyle = color.replace('rgb', 'rgba').replace(')', ',0.18)');
  x.fillRect(0, 40, 1024, 176);
  x.strokeStyle = INK;
  x.globalAlpha = 0.5;
  x.lineWidth = 4;
  x.beginPath(); x.moveTo(0, 128); x.lineTo(1024, 128); x.stroke();
  x.lineWidth = 2;
  for (let i = 0; i < 22; i += 1) {
    const xx = rng() * 1024;
    x.globalAlpha = 0.15 + rng() * 0.2;
    x.beginPath(); x.moveTo(xx, 44 + rng() * 30); x.lineTo(xx + (rng() - 0.5) * 60, 212 - rng() * 30); x.stroke();
  }
  x.globalAlpha = 0.9;
  x.lineWidth = 5;
  x.beginPath(); x.moveTo(0, 40); x.lineTo(1024, 40); x.moveTo(0, 216); x.lineTo(1024, 216); x.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function cloudTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const x = c.getContext('2d')!;
  const puffs = [[130, 160, 70], [210, 120, 90], [300, 130, 80], [380, 165, 62], [250, 180, 70]];
  const path = () => { x.beginPath(); for (const [px, py, r] of puffs) { x.moveTo(px + r, py); x.arc(px, py, r, 0, Math.PI * 2); } };
  x.lineWidth = 14;
  x.strokeStyle = INK;
  path(); x.stroke();
  x.fillStyle = '#ffffff';
  path(); x.fill();
  x.fillStyle = 'rgba(150,200,255,0.55)';
  x.beginPath(); x.ellipse(255, 215, 150, 26, 0, 0, Math.PI * 2); x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Environment {
  readonly group = new THREE.Group();
  readonly key: THREE.SpotLight;
  private sky: THREE.Mesh;
  private clouds: THREE.Mesh[] = [];
  private cloudSpeed: number[] = [];
  private beacons: THREE.Mesh[] = [];
  private holoRings: THREE.Group;
  private trimMat: THREE.MeshBasicMaterial;
  cityStrip!: THREE.Mesh;
  private diorama!: THREE.InstancedMesh;
  private dioramaMat!: THREE.ShaderMaterial;
  private districtHeat = new Float32Array(5);
  private districtTarget = new Float32Array(5);
  private dioramaBase: { x: number; h: number; d: number }[] = [];
  hqStrip!: THREE.Mesh;
  private mat: THREE.Mesh | null = null;
  private matKey = '';

  constructor(scene: THREE.Scene, quality: 'high' | 'low') {
    scene.fog = new THREE.Fog('#bfe6ff', 60, 150);
    scene.background = new THREE.Color('#8fd0ff');

    // sky dome: saturated comic blue fading to a pale horizon, with a halftone band and sun rays
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `varying vec3 vP; uniform float uTime;
        void main(){
          float h = vP.y;
          vec3 top = vec3(0.16, 0.48, 1.0); vec3 mid = vec3(0.42, 0.76, 1.0); vec3 hor = vec3(0.86, 0.95, 1.0);
          vec3 c = mix(hor, mid, smoothstep(-0.02, 0.2, h)); c = mix(c, top, smoothstep(0.2, 0.7, h));
          c = mix(c, vec3(0.75, 0.88, 1.0), smoothstep(0.0, -0.3, h));
          // sun burst rays radiating from behind the board
          float ang = atan(vP.x, -vP.z);
          float rays = step(0.5, fract(ang * 6.0 + uTime * 0.01));
          c = mix(c, c * 1.08 + vec3(0.04, 0.03, 0.0), rays * smoothstep(0.0, 0.25, h) * 0.6);
          // Ben-Day dots near the horizon
          vec2 g = fract(vec2(ang * 60.0, h * 60.0)) - 0.5;
          float dot = step(length(g), 0.18) * smoothstep(0.25, 0.02, h) * smoothstep(-0.1, 0.02, h);
          c = mix(c, vec3(1.0, 0.85, 0.55), dot * 0.5);
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    this.group.add(this.sky);

    // lights: bright sky fill + warm sun key
    this.group.add(new THREE.HemisphereLight('#e8f4ff', '#ffe0b0', 0.75));
    this.key = new THREE.SpotLight('#fff6e0', 45, 45, 0.7, 0.5, 1.2);
    this.key.position.set(-3, 14, 7);
    this.key.target.position.set(0, 0, 0);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.02;
    this.group.add(this.key, this.key.target);
    const sun = new THREE.DirectionalLight('#fff2d0', 0.45);
    sun.position.set(20, 30, 10);
    this.group.add(sun);

    // table slab: a comic page on a black ink-bordered board
    const tableMat = new THREE.MeshStandardMaterial({ map: tableTexture(), color: '#ece5d4', roughness: 0.95, metalness: 0 });
    const side = new THREE.MeshToonMaterial({ color: '#e8402a', gradientMap: toonGradient() });
    const table = new THREE.Mesh(new THREE.BoxGeometry(24, 0.5, 17), [side, side, tableMat, new THREE.MeshBasicMaterial({ color: INK }), side, side]);
    table.position.y = -0.25;
    table.receiveShadow = true;
    this.group.add(table);
    // thick border trims along the table edge (state-coloured)
    this.trimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd23d') });
    const trimGeoX = new THREE.BoxGeometry(24.3, 0.12, 0.18);
    const trimGeoZ = new THREE.BoxGeometry(0.18, 0.12, 17.3);
    for (const [g, x, z] of [[trimGeoX, 0, 8.5], [trimGeoX, 0, -8.5], [trimGeoZ, 12, 0], [trimGeoZ, -12, 0]] as const) {
      const m = new THREE.Mesh(g, this.trimMat);
      m.position.set(x, 0.0, z);
      this.group.add(m);
      const ink = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
      ink.scale.set(1.004, 1.6, 1.6);
      ink.position.copy(m.position);
      this.group.add(ink);
    }
    const bevel = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.3, 17.6), new THREE.MeshToonMaterial({ color: '#2a5bd7', gradientMap: toonGradient() }));
    bevel.position.y = -0.62;
    this.group.add(bevel);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.5, 30, 24, 1, true), new THREE.MeshToonMaterial({ color: '#2a5bd7', gradientMap: toonGradient() }));
    pillar.position.y = -15.8;
    this.group.add(pillar);

    this.cityStrip = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.85), new THREE.MeshBasicMaterial({ map: stripTexture('rgb(255,61,90)', 5), transparent: true, depthWrite: false }));
    this.cityStrip.rotation.x = -Math.PI / 2;
    this.hqStrip = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.85), new THREE.MeshBasicMaterial({ map: stripTexture('rgb(255,194,61)', 9), transparent: true, depthWrite: false }));
    this.hqStrip.rotation.x = -Math.PI / 2;
    this.group.add(this.cityStrip, this.hqStrip);

    this.group.add(this.buildSkyline(quality));
    this.buildDiorama();
    this.buildClouds(quality);

    // "danger" rings above the mastermind: solid comic action rings
    this.holoRings = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3d6d'), transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 3; i += 1) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.82 + i * 0.07, 0.85 + i * 0.07, 64, 1, 0, Math.PI * (1.2 + i * 0.3)), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02 + i * 0.01;
      this.holoRings.add(ring);
    }
    this.group.add(this.holoRings);

    scene.add(this.group);
  }

  private buildClouds(quality: 'high' | 'low'): void {
    const tex = cloudTexture();
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const rng = createSeededRandom(77);
    const n = quality === 'high' ? 14 : 8;
    for (let i = 0; i < n; i += 1) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(16, 8), mat);
      const a = -Math.PI / 2 + (rng() - 0.5) * 2.6;
      const r = 70 + rng() * 40;
      m.position.set(Math.cos(a) * r, 6 + rng() * 30, Math.sin(a) * r - 4);
      const s = 0.8 + rng() * 1.4;
      m.scale.set(s, s, s);
      m.lookAt(0, m.position.y, 0);
      this.clouds.push(m);
      this.cloudSpeed.push((0.4 + rng() * 0.6) * (rng() > 0.5 ? 1 : -1) * 0.01);
      this.group.add(m);
    }
  }

  /** Miniature of the five city districts behind the city row; districts flash red when a villain occupies them. */
  private buildDiorama(): void {
    const rng = createSeededRandom(7);
    const PER = 7;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    this.dioramaMat = new THREE.ShaderMaterial({
      vertexShader: `attribute float aDistrict; varying float vD; varying vec3 vP; varying vec3 vN; varying vec3 vL;
        void main(){ vD = aDistrict; vL = position; vN = normal; vec4 w = modelMatrix * instanceMatrix * vec4(position,1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uHeat[5]; uniform float uTime; varying float vD; varying vec3 vP; varying vec3 vN; varying vec3 vL;
        void main(){
          int d = int(vD + 0.5); float heat = 0.0;
          for (int i = 0; i < 5; i++) { if (i == d) heat = uHeat[i]; }
          vec3 calm = vec3(0.55, 0.82, 1.0); vec3 hot = vec3(1.0, 0.25, 0.25);
          vec3 c = mix(calm, hot, heat * (0.75 + 0.25 * sin(uTime * 6.0)));
          float shade = vN.y > 0.5 ? 1.0 : (abs(vN.x) > 0.5 ? 0.78 : 0.9);
          vec2 f = abs(vN.y) > 0.5 ? vL.xz : (abs(vN.x) > 0.5 ? vL.zy : vL.xy);
          vec2 e = min(fract(f + 0.5), 1.0 - fract(f + 0.5));
          float edge = 1.0 - step(0.06, min(e.x, abs(vN.y) > 0.5 ? e.y : e.x));
          float win = abs(vN.y) > 0.5 ? 0.0 : step(0.6, fract(vP.y * 6.0)) * step(0.35, fract(f.x * 3.0 + 0.5)) * 0.25;
          vec3 col = c * shade - win;
          col = mix(col, vec3(0.08, 0.07, 0.06), edge);
          gl_FragColor = vec4(col, 1.0);
        }`,
      uniforms: { uHeat: { value: Array.from(this.districtHeat) }, uTime: { value: 0 } },
    });
    const n = 5 * PER;
    this.diorama = new THREE.InstancedMesh(geo, this.dioramaMat, n);
    const district = new Float32Array(n);
    for (let d = 0; d < 5; d += 1) {
      for (let k = 0; k < PER; k += 1) {
        const i = d * PER + k;
        district[i] = d;
        const hero = k === 0;
        this.dioramaBase.push({ x: (rng() - 0.5) * 0.9, h: hero ? 0.9 + rng() * 0.35 : 0.25 + rng() * 0.45, d: (rng() - 0.5) * 0.35 });
      }
    }
    geo.setAttribute('aDistrict', new THREE.InstancedBufferAttribute(district, 1));
    this.diorama.frustumCulled = false;
    this.diorama.renderOrder = 2;
    this.group.add(this.diorama);
  }

  /** Lay the diorama out behind the city row: one district per city slot. */
  placeDiorama(xs: number[], z: number, scale: number): void {
    const m = new THREE.Matrix4();
    const PER = 7;
    for (let d = 0; d < 5; d += 1) {
      for (let k = 0; k < PER; k += 1) {
        const b = this.dioramaBase[d * PER + k];
        const w = (k === 0 ? 0.2 : 0.14) * scale;
        m.makeScale(w, b.h * scale, w * 0.9);
        m.setPosition(xs[d] + b.x * scale, 0.01, z + b.d * scale);
        this.diorama.setMatrixAt(d * PER + k, m);
      }
    }
    this.diorama.instanceMatrix.needsUpdate = true;
  }

  /** Lay the play mat under the card zones (bounds in world units, margin added around them). */
  placeMat(b: { minX: number; maxX: number; minZ: number; maxZ: number }, mx: number, mz: number): number {
    const w = b.maxX - b.minX + mx * 2;
    const d = b.maxZ - b.minZ + mz * 2;
    const key = `${w.toFixed(2)}x${d.toFixed(2)}`;
    if (key !== this.matKey) {
      this.matKey = key;
      if (this.mat) { this.mat.geometry.dispose(); ((this.mat.material as THREE.MeshStandardMaterial).map)?.dispose(); (this.mat.material as THREE.Material).dispose(); this.group.remove(this.mat); }
      this.mat = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: matTexture(w, d), roughness: 0.92, metalness: 0, transparent: true }));
      this.mat.rotation.x = -Math.PI / 2;
      this.mat.receiveShadow = true;
      this.mat.renderOrder = -1;
      this.group.add(this.mat);
    }
    this.mat!.position.set((b.minX + b.maxX) / 2, 0.002, (b.minZ + b.maxZ) / 2);
    return w;
  }

  setDistricts(occupied: boolean[]): void {
    for (let i = 0; i < 5; i += 1) this.districtTarget[i] = occupied[i] ? 1 : 0;
  }

  setDioramaVisible(v: boolean): void { this.diorama.visible = v; }

  placeHolo(x: number, z: number, scale: number): void {
    this.holoRings.position.set(x, 0, z);
    this.holoRings.scale.set(scale * 0.78, scale, scale * 1.0);
  }

  setHoloColor(c: string): void {
    for (const r of this.holoRings.children) ((r as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(c);
  }

  setTrimColor(c: string, _intensity = 1): void {
    this.trimMat.color.set(c);
  }

  private buildSkyline(quality: 'high' | 'low'): THREE.Group {
    const g = new THREE.Group();
    const rng = createSeededRandom(1234);
    // daytime window grid: sky-blue panes with white glints on a white base (tinted per building)
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const x = c.getContext('2d')!;
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, 128, 256);
    for (let yy = 6; yy < 256; yy += 16) {
      for (let xx = 6; xx < 128; xx += 16) {
        x.fillStyle = rng() > 0.85 ? '#ffe9a0' : '#7fc4ff';
        x.fillRect(xx, yy, 9, 10);
        x.fillStyle = 'rgba(255,255,255,0.9)';
        x.fillRect(xx + 1, yy + 1, 3, 3);
        x.strokeStyle = INK;
        x.lineWidth = 1.5;
        x.strokeRect(xx, yy, 9, 10);
      }
    }
    const wt = new THREE.CanvasTexture(c);
    wt.colorSpace = THREE.SRGBColorSpace;
    wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
    const mat = new THREE.MeshToonMaterial({ map: wt, gradientMap: toonGradient() });
    const inkMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
    const n = quality === 'high' ? 420 : 220;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const inst = new THREE.InstancedMesh(geo, mat, n);
    const hull = new THREE.InstancedMesh(geo, inkMat, n);
    const palette = ['#ffd23d', '#ff5a4a', '#4aa8ff', '#5ad48a', '#ff9a3d', '#fff1d0', '#ff8ac8', '#b48aff', '#8ae6ff'].map((h) => new THREE.Color(h));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i += 1) {
      const a = rng() * Math.PI * 2;
      const r = 16 + Math.pow(rng(), 0.7) * 70;
      const w = 2 + rng() * 5;
      const h = 8 + Math.pow(rng(), 2) * 50 + (r > 50 ? 20 : 0);
      const d = w * (0.6 + rng() * 0.8);
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r - 4;
      q.setFromAxisAngle(up, rng() * Math.PI);
      m.compose(new THREE.Vector3(px, -45, pz), q, new THREE.Vector3(w, h, d));
      inst.setMatrixAt(i, m);
      inst.setColorAt(i, palette[Math.floor(rng() * palette.length)]);
      const o = 0.35;
      m.compose(new THREE.Vector3(px, -45 - o, pz), q, new THREE.Vector3(w + o * 2, h + o * 2, d + o * 2));
      hull.setMatrixAt(i, m);
      if (rng() > 0.95 && this.beacons.length < 16) {
        const bm = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2d2d' }));
        bm.position.set(px, -45 + h + 0.5, pz);
        this.beacons.push(bm);
        g.add(bm);
      }
    }
    g.add(inst, hull);
    // sunlit ground under the city
    const ground = new THREE.Mesh(new THREE.CircleGeometry(120, 48), new THREE.MeshBasicMaterial({ color: '#a8d8ff' }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -44;
    g.add(ground);
    // floating billboards with comic lettering
    const signs = ['VIGIL', 'HALCYON', 'POW! COLA', 'KESTREL AIR', 'DAILY STAR'];
    const boardMat = (col: string) => new THREE.MeshToonMaterial({ color: col, gradientMap: toonGradient() });
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i - 2) * 0.5;
      const pos = new THREE.Vector3(Math.cos(a) * 32, -6 + i * 2.2, Math.sin(a) * 32 - 4);
      const back = new THREE.Mesh(new THREE.BoxGeometry(8.6, 2.5, 0.2), boardMat(['#ffffff', '#fff1a0', '#ffd0e0', '#d0f0ff', '#e0ffd0'][i]));
      const ink = new THREE.Mesh(new THREE.BoxGeometry(8.9, 2.8, 0.15), new THREE.MeshBasicMaterial({ color: INK }));
      const t = labelTexture(signs[i], ['#ff3d3d', '#2a7bff', '#ff9a1f', '#18b36b', '#b43dff'][i]);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      for (const o of [ink, back, s]) { o.position.copy(pos); o.lookAt(0, -2, 0); g.add(o); }
      s.translateZ(0.12);
      ink.translateZ(-0.05);
    }
    return g;
  }

  update(dt: number, time: number): void {
    for (let i = 0; i < this.clouds.length; i += 1) {
      const c = this.clouds[i];
      const a = Math.atan2(c.position.z + 4, c.position.x) + this.cloudSpeed[i] * dt;
      const r = Math.hypot(c.position.x, c.position.z + 4);
      c.position.x = Math.cos(a) * r;
      c.position.z = Math.sin(a) * r - 4;
      c.lookAt(0, c.position.y, 0);
    }
    (this.sky.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
    this.holoRings.children.forEach((r, i) => { r.rotation.z = time * (0.3 + i * 0.25) * (i % 2 ? -1 : 1); });
    const heat = this.dioramaMat.uniforms.uHeat.value as number[];
    for (let i = 0; i < 5; i += 1) {
      this.districtHeat[i] = dt <= 0 ? this.districtTarget[i] : this.districtHeat[i] + (this.districtTarget[i] - this.districtHeat[i]) * Math.min(1, dt * 4);
      heat[i] = this.districtHeat[i];
    }
    this.dioramaMat.uniforms.uTime.value = time;
    for (let i = 0; i < this.beacons.length; i += 1) this.beacons[i].visible = Math.sin(time * 2 + i) > -0.3;
  }
}

export { roundedRectGeometry };
