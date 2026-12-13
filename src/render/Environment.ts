import * as THREE from 'three';
import { roundedRectGeometry } from './CardView';
import { createSeededRandom } from '../utils/random';

const HEAD = '"Oxanium", "Segoe UI", sans-serif';

function tableTexture(): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const S = 1024;
  const rng = createSeededRandom(7);
  const mk = () => { const c = document.createElement('canvas'); c.width = S; c.height = S; return c; };
  const base = mk();
  const em = mk();
  const ro = mk();
  const b = base.getContext('2d')!;
  const e = em.getContext('2d')!;
  const r = ro.getContext('2d')!;
  // carbon weave base
  b.fillStyle = '#161b28';
  b.fillRect(0, 0, S, S);
  // engraved hex lattice
  b.strokeStyle = 'rgba(120,150,210,0.10)';
  b.lineWidth = 2;
  const hs = 42;
  for (let yy = 0; yy < S + hs; yy += hs * 0.866) {
    for (let xx = 0; xx < S + hs; xx += hs * 1.5) {
      const off = (Math.round(yy / (hs * 0.866)) % 2) * hs * 0.75;
      b.beginPath();
      for (let k = 0; k < 6; k += 1) { const a = (k * Math.PI) / 3; b.lineTo(xx + off + Math.cos(a) * hs * 0.5, yy + Math.sin(a) * hs * 0.5); }
      b.closePath();
      b.stroke();
    }
  }
  for (let y = 0; y < S; y += 8) {
    for (let x = 0; x < S; x += 8) {
      const odd = ((x + y) / 8) % 2;
      b.fillStyle = odd ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.18)';
      b.fillRect(x, y, 8, 8);
    }
  }
  r.fillStyle = '#8a8a8a';
  r.fillRect(0, 0, S, S);
  for (let i = 0; i < 4000; i += 1) {
    r.fillStyle = `rgba(${rng() > 0.5 ? 255 : 0},${rng() > 0.5 ? 255 : 0},${rng() > 0.5 ? 255 : 0},0.06)`;
    r.fillRect(rng() * S, rng() * S, 2 + rng() * 30, 1);
  }
  // panel seams
  b.strokeStyle = 'rgba(0,0,0,0.6)';
  b.lineWidth = 3;
  for (let i = 0; i <= 4; i += 1) {
    b.beginPath(); b.moveTo((i * S) / 4, 0); b.lineTo((i * S) / 4, S); b.stroke();
    b.beginPath(); b.moveTo(0, (i * S) / 4); b.lineTo(S, (i * S) / 4); b.stroke();
  }
  b.strokeStyle = 'rgba(120,160,220,0.08)';
  b.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    b.beginPath(); b.moveTo((i * S) / 4 + 2, 0); b.lineTo((i * S) / 4 + 2, S); b.stroke();
  }
  // circuit traces (emissive)
  e.fillStyle = '#000';
  e.fillRect(0, 0, S, S);
  e.lineCap = 'round';
  for (let i = 0; i < 26; i += 1) {
    let x = Math.floor(rng() * 32) * 32;
    let y = Math.floor(rng() * 32) * 32;
    const col = rng() > 0.7 ? '#ff2d6d' : '#2fe0ff';
    e.strokeStyle = col;
    e.globalAlpha = 0.25 + rng() * 0.35;
    e.lineWidth = 1.5;
    e.beginPath();
    e.moveTo(x, y);
    for (let k = 0; k < 5; k += 1) {
      const dir = Math.floor(rng() * 4);
      const len = 32 * (1 + Math.floor(rng() * 4));
      if (dir === 0) x += len; else if (dir === 1) x -= len; else if (dir === 2) y += len; else y -= len;
      if (rng() > 0.5) { x += 16; y += 16; }
      e.lineTo(x, y);
    }
    e.stroke();
    e.fillStyle = col;
    e.beginPath();
    e.arc(x, y, 3, 0, Math.PI * 2);
    e.fill();
  }
  e.globalAlpha = 1;
  const mkT = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 3);
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: mkT(base, true), emissive: mkT(em, true), rough: mkT(ro, false) };
}

const labelCache = new Map<string, THREE.CanvasTexture>();
export function labelTexture(text: string, color: string, sub = '', cache = true): THREE.CanvasTexture {
  const key = `${text}|${color}|${sub}`;
  const hit = cache ? labelCache.get(key) : undefined;
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.font = `700 54px ${HEAD}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.shadowColor = color;
  x.shadowBlur = 18;
  x.fillStyle = color;
  x.fillText(text.toUpperCase(), 256, sub ? 52 : 64);
  if (sub) {
    x.font = `600 30px ${HEAD}`;
    x.globalAlpha = 0.75;
    x.fillText(sub.toUpperCase(), 256, 102);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (cache) labelCache.set(key, t);
  return t;
}

const padVert = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `;
const padFrag = /* glsl */ `
  varying vec2 vUv; uniform vec3 uColor; uniform float uTime; uniform float uAlert; uniform float uActive;
  float sdRound(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r; }
  void main(){
    vec2 p=(vUv-0.5)*vec2(1.3,1.7);
    float d=sdRound(p, vec2(0.56,0.76), 0.08);
    float line = exp(-abs(d)*90.0);
    float inner = step(d,0.0);
    // animated scan dashes along border
    float ang = atan(p.y,p.x);
    float dash = smoothstep(0.4,0.6,sin(ang*14.0 - uTime*2.0));
    float grid = inner * (step(0.96, fract(vUv.x*10.0)) + step(0.97, fract(vUv.y*14.0))) * 0.08;
    float scan = inner * exp(-abs(fract(vUv.y - uTime*0.25)-0.5)*30.0) * 0.12;
    vec3 col = mix(uColor, vec3(1.0,0.15,0.2), uAlert*(0.6+0.4*sin(uTime*8.0)));
    float a = line*(0.55+0.45*dash)*(0.7+uActive) + grid + scan + inner*0.04;
    gl_FragColor = vec4(col*a*1.6, a);
  }`;

export interface Pad {
  mesh: THREE.Mesh;
  uniforms: { uColor: { value: THREE.Color }; uTime: { value: number }; uAlert: { value: number }; uActive: { value: number } };
  label: THREE.Mesh;
}

export function createPad(color: string, label: string, sub = ''): Pad {
  const uniforms = { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 }, uAlert: { value: 0 }, uActive: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.7), new THREE.ShaderMaterial({
    vertexShader: padVert, fragmentShader: padFrag, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.005;
  const lt = labelTexture(label, color, sub);
  const lbl = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }));
  lbl.rotation.x = -Math.PI / 2;
  lbl.position.set(0, 0.006, 0.98);
  mesh.add(lbl);
  lbl.rotation.set(0, 0, 0);
  lbl.position.set(0, -0.98, 0.001);
  return { mesh, uniforms, label: lbl };
}

export function stripTexture(color: string, seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const x = c.getContext('2d')!;
  const rng = createSeededRandom(seed);
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.5, color.replace('rgb', 'rgba').replace(')', ',0.10)'));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 1024, 256);
  // street map: main avenues + side streets + blocks
  x.strokeStyle = color;
  x.globalAlpha = 0.55;
  x.lineWidth = 3;
  x.beginPath(); x.moveTo(0, 128); x.lineTo(1024, 128); x.stroke();
  x.lineWidth = 1.5;
  for (let i = 0; i < 26; i += 1) {
    const xx = rng() * 1024;
    x.globalAlpha = 0.18 + rng() * 0.3;
    x.beginPath(); x.moveTo(xx, 20 + rng() * 40); x.lineTo(xx + (rng() - 0.5) * 60, 236 - rng() * 40); x.stroke();
  }
  for (let i = 0; i < 70; i += 1) {
    x.globalAlpha = 0.08 + rng() * 0.16;
    x.fillStyle = color;
    x.fillRect(rng() * 1024, 30 + rng() * 196, 6 + rng() * 26, 4 + rng() * 14);
  }
  // tick marks
  x.globalAlpha = 0.6;
  for (let i = 0; i <= 64; i += 1) x.fillRect(i * 16, i % 4 ? 250 : 244, 2, i % 4 ? 6 : 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class Environment {
  readonly group = new THREE.Group();
  readonly key: THREE.SpotLight;
  private rain: THREE.LineSegments;
  private rainPos: Float32Array;
  private readonly rainSpeed: Float32Array;
  private sky: THREE.Mesh;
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

  constructor(scene: THREE.Scene, quality: 'high' | 'low') {
    scene.fog = new THREE.FogExp2('#0a0716', 0.018);
    scene.background = new THREE.Color('#05040c');

    // sky dome
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `varying vec3 vP; uniform float uTime;
        void main(){ float h=vP.y; vec3 top=vec3(0.02,0.015,0.05); vec3 mid=vec3(0.16,0.04,0.22); vec3 hor=vec3(0.55,0.12,0.32);
          vec3 c = mix(hor, mid, smoothstep(-0.05,0.18,h)); c = mix(c, top, smoothstep(0.15,0.6,h));
          c = mix(c, vec3(0.03,0.01,0.05), smoothstep(-0.02,-0.3,h));
          c += vec3(0.1,0.5,0.7)*exp(-abs(h+0.02)*30.0)*0.25;
          gl_FragColor=vec4(c,1.0);} `,
    }));
    this.group.add(this.sky);

    // lights
    this.group.add(new THREE.HemisphereLight('#7a8cff', '#1a0612', 0.55));
    this.key = new THREE.SpotLight('#fff1e0', 80, 40, 0.65, 0.6, 1.5);
    this.key.position.set(-2, 13, 6);
    this.key.target.position.set(0, 0, 0);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.02;
    this.group.add(this.key, this.key.target);
    const rimL = new THREE.PointLight('#ff2d8a', 30, 30, 1.8);
    rimL.position.set(-10, 3, -4);
    const rimR = new THREE.PointLight('#2fd6ff', 30, 30, 1.8);
    rimR.position.set(10, 3, -4);
    this.group.add(rimL, rimR);

    // table slab
    const tex = tableTexture();
    const tableMat = new THREE.MeshStandardMaterial({
      map: tex.map, emissiveMap: tex.emissive, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.28,
      roughnessMap: tex.rough, roughness: 0.55, metalness: 0.6,
    });
    const table = new THREE.Mesh(new THREE.BoxGeometry(24, 0.5, 17), [
      new THREE.MeshStandardMaterial({ color: '#10131c', roughness: 0.4, metalness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: '#10131c', roughness: 0.4, metalness: 0.8 }),
      tableMat,
      new THREE.MeshStandardMaterial({ color: '#06070b' }),
      new THREE.MeshStandardMaterial({ color: '#10131c', roughness: 0.4, metalness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: '#10131c', roughness: 0.4, metalness: 0.8 }),
    ]);
    table.position.y = -0.25;
    table.receiveShadow = true;
    this.group.add(table);
    // emissive trims along table edge
    this.trimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#2fe0ff').multiplyScalar(2.2) });
    const trimGeoX = new THREE.BoxGeometry(24.04, 0.05, 0.05);
    const trimGeoZ = new THREE.BoxGeometry(0.05, 0.05, 17.04);
    for (const [g, x, z] of [[trimGeoX, 0, 8.5], [trimGeoX, 0, -8.5], [trimGeoZ, 12, 0], [trimGeoZ, -12, 0]] as const) {
      const m = new THREE.Mesh(g, this.trimMat);
      m.position.set(x, 0.0, z);
      this.group.add(m);
    }
    // lower bevel
    const bevel = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.3, 17.6), new THREE.MeshStandardMaterial({ color: '#07080d', roughness: 0.3, metalness: 0.9 }));
    bevel.position.y = -0.62;
    this.group.add(bevel);
    // support pillar to the city below
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.5, 30, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#0b0d14', roughness: 0.5, metalness: 0.7 }));
    pillar.position.y = -15.8;
    this.group.add(pillar);

    // warm key-light pool + strips under city / HQ rows (positioned by board)
    const pool = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: (() => {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const x = c.getContext('2d')!; const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, 'rgba(70,90,150,0.35)'); gr.addColorStop(0.6, 'rgba(40,40,90,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() }));
    pool.rotation.x = -Math.PI / 2;
    pool.scale.set(1.3, 0.7, 1);
    pool.position.y = 0.002;
    this.group.add(pool);
    this.cityStrip = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.85), new THREE.MeshBasicMaterial({ map: stripTexture('rgb(255,61,90)', 5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 }));
    this.cityStrip.rotation.x = -Math.PI / 2;
    this.hqStrip = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 1.85), new THREE.MeshBasicMaterial({ map: stripTexture('rgb(255,194,61)', 9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
    this.hqStrip.rotation.x = -Math.PI / 2;
    this.group.add(this.cityStrip, this.hqStrip);

    // skyline
    this.group.add(this.buildSkyline(quality));
    this.buildDiorama();

    // hologram rings (positioned by board above mastermind)
    this.holoRings = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3d6d').multiplyScalar(2), transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 3; i += 1) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.82 + i * 0.07, 0.835 + i * 0.07, 64, 1, 0, Math.PI * (1.2 + i * 0.3)), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02 + i * 0.01;
      this.holoRings.add(ring);
    }
    this.group.add(this.holoRings);

    // rain
    const count = quality === 'high' ? 1600 : 700;
    this.rainPos = new Float32Array(count * 6);
    this.rainSpeed = new Float32Array(count);
    const rng = createSeededRandom(99);
    for (let i = 0; i < count; i += 1) {
      let x = (rng() - 0.5) * 60;
      const y = rng() * 30 - 5;
      const z = (rng() - 0.5) * 50 - 6;
      if (Math.abs(x) < 13 && Math.abs(z) < 9.5) x += x < 0 ? -13 : 13;
      this.rainPos.set([x, y, z, x - 0.05, y - 0.6, z], i * 6);
      this.rainSpeed[i] = 14 + rng() * 10;
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#8fb4ff', transparent: true, opacity: 0.22, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.group.add(this.rain);

    scene.add(this.group);
  }

  /** Holographic miniature of the five city districts; districts glow hot when a villain occupies them. */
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
          vec3 calm = vec3(0.18, 0.75, 1.0); vec3 hot = vec3(1.0, 0.24, 0.36);
          vec3 c = mix(calm, hot, heat);
          // edges of each box face + horizontal scan floors
          vec2 f = abs(vN.y) > 0.5 ? vL.xz : (abs(vN.x) > 0.5 ? vL.zy : vL.xy);
          vec2 e = min(fract(f + 0.5), 1.0 - fract(f + 0.5));
          float edge = 1.0 - smoothstep(0.0, 0.06, min(e.x, abs(vN.y) > 0.5 ? e.y : 1.0));
          float vert = abs(vN.y) > 0.5 ? 0.0 : 1.0 - smoothstep(0.0, 0.05, min(abs(vL.x) > 0.49 || abs(vL.z) > 0.49 ? 1.0 : 1.0, min(abs(abs(f.x) - 0.5), 1.0)));
          float floors = (1.0 - smoothstep(0.0, 0.12, abs(fract(vP.y * 7.0) - 0.5) * 2.0 - 0.75)) * 0.35;
          float scan = smoothstep(0.85, 1.0, sin(vP.y * 3.0 - uTime * 2.5 + vD) * 0.5 + 0.5);
          float flick = 0.9 + 0.1 * sin(uTime * 23.0 + vD * 3.1);
          float a = (0.10 + max(vert, edge) * 0.75 + floors * 0.5 + scan * 0.35) * flick * (0.65 + heat * 0.6);
          gl_FragColor = vec4(c * a * 1.6, a);
        }`,
      uniforms: { uHeat: { value: Array.from(this.districtHeat) }, uTime: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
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

  setDistricts(occupied: boolean[]): void {
    for (let i = 0; i < 5; i += 1) this.districtTarget[i] = occupied[i] ? 1 : 0;
  }

  setDioramaVisible(v: boolean): void { this.diorama.visible = v; }

  placeHolo(x: number, z: number, scale: number): void {
    this.holoRings.position.set(x, 0, z);
    this.holoRings.scale.set(scale * 0.78, scale, scale * 1.0);
  }

  setHoloColor(c: string): void {
    for (const r of this.holoRings.children) ((r as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(c).multiplyScalar(2);
  }

  setTrimColor(c: string, intensity = 2.2): void {
    this.trimMat.color.set(c).multiplyScalar(intensity);
  }

  private buildSkyline(quality: 'high' | 'low'): THREE.Group {
    const g = new THREE.Group();
    const rng = createSeededRandom(1234);
    // window texture
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const x = c.getContext('2d')!;
    x.fillStyle = '#000';
    x.fillRect(0, 0, 128, 256);
    for (let yy = 4; yy < 256; yy += 8) {
      for (let xx = 4; xx < 128; xx += 8) {
        const v = rng();
        if (v > 0.62) {
          x.fillStyle = v > 0.95 ? '#ff4dc4' : v > 0.9 ? '#4de1ff' : `rgba(255,${190 + Math.floor(rng() * 50)},140,${0.4 + rng() * 0.6})`;
          x.fillRect(xx, yy, 4, 5);
        }
      }
    }
    const wt = new THREE.CanvasTexture(c);
    wt.colorSpace = THREE.SRGBColorSpace;
    wt.wrapS = wt.wrapT = THREE.RepeatWrapping;
    const mat = new THREE.MeshStandardMaterial({ color: '#0c0e18', roughness: 0.7, metalness: 0.4, emissive: '#ffffff', emissiveMap: wt, emissiveIntensity: 1.4 });
    const n = quality === 'high' ? 520 : 260;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const inst = new THREE.InstancedMesh(geo, mat, n);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < n; i += 1) {
      const a = rng() * Math.PI * 2;
      const r = 16 + Math.pow(rng(), 0.7) * 70;
      const w = 2 + rng() * 5;
      const h = 8 + Math.pow(rng(), 2) * 50 + (r > 50 ? 20 : 0);
      const px = Math.cos(a) * r;
      const pz = Math.sin(a) * r - 4;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI);
      m.compose(new THREE.Vector3(px, -45, pz), q, new THREE.Vector3(w, h, w * (0.6 + rng() * 0.8)));
      inst.setMatrixAt(i, m);
      if (rng() > 0.93 && this.beacons.length < 24) {
        const bm = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2d4d').multiplyScalar(3) }));
        bm.position.set(px, -45 + h + 0.5, pz);
        this.beacons.push(bm);
        g.add(bm);
      }
    }
    g.add(inst);
    // glowing haze plane under the city
    const haze = new THREE.Mesh(new THREE.CircleGeometry(120, 48), new THREE.MeshBasicMaterial({ color: '#3a0a3a', transparent: true, opacity: 0.9 }));
    haze.rotation.x = -Math.PI / 2;
    haze.position.y = -44;
    g.add(haze);
    // a few hovering billboards (procedural neon signage)
    const signs = ['VIGIL', 'HALCYON', 'NOODLE 24', 'KESTREL AIR', 'NO SIGNAL'];
    for (let i = 0; i < 5; i += 1) {
      const t = labelTexture(signs[i], ['#ff3dcf', '#2fe0ff', '#ffc23d', '#3dffa2', '#ff3d3d'][i]);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true }));
      const a = -Math.PI / 2 + (i - 2) * 0.5;
      s.position.set(Math.cos(a) * 32, -6 + i * 2.2, Math.sin(a) * 32 - 4);
      s.lookAt(0, -2, 0);
      g.add(s);
    }
    return g;
  }

  update(dt: number, time: number): void {
    const p = this.rainPos;
    const n = this.rainSpeed.length;
    for (let i = 0; i < n; i += 1) {
      const o = i * 6;
      const d = this.rainSpeed[i] * dt;
      p[o + 1] -= d;
      p[o + 4] -= d;
      if (p[o + 1] < -12) { p[o + 1] += 36; p[o + 4] += 36; }
    }
    (this.rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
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
