import * as THREE from 'three';
import { createSeededRandom } from '../utils/random';

const MAX_P = 2400;

const pVert = /* glsl */ `
  attribute float aSize; attribute vec4 aColor; varying vec4 vColor; uniform float uScale;
  void main(){ vColor=aColor; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*uScale/max(0.1,-mv.z); gl_Position=projectionMatrix*mv; }`;
const pFrag = /* glsl */ `
  varying vec4 vColor;
  void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5) discard; float ink=step(0.34,r); vec3 c=mix(vColor.rgb, vec3(0.08,0.07,0.06), ink);
    gl_FragColor=vec4(c, vColor.a); }`;

interface Ring { mesh: THREE.Mesh; life: number; max: number; grow: number; mat: THREE.ShaderMaterial }
interface Bolt { line: THREE.Line; life: number; max: number }
interface Slash { mesh: THREE.Mesh; life: number; max: number; mat: THREE.ShaderMaterial }

const ringFrag = /* glsl */ `varying vec2 vUv; uniform vec3 uColor; uniform float uT;
  void main(){ float r=length(vUv-0.5)*2.0; float w=0.06+0.12*(1.0-uT); float band=exp(-pow((r-0.85)/w,2.0)); float inner=smoothstep(0.85,0.0,r)*0.15*(1.0-uT);
  float hw=0.04+0.06*(1.0-uT); float b=step(abs(r-0.85),hw); float e=step(abs(r-0.85),hw+0.025)-b; float a=(b+e+inner)*(1.0-uT*uT);
  gl_FragColor=vec4(mix(vec3(0.08,0.07,0.06), uColor, b+inner), a);} `;
const slashFrag = /* glsl */ `varying vec2 vUv; uniform vec3 uColor; uniform float uT;
  void main(){ float head = uT*1.6; float x=vUv.x; float vis = smoothstep(head-0.6, head-0.05, x) * (1.0-smoothstep(head-0.05, head, x));
  float core = exp(-pow((vUv.y-0.5)/0.12,2.0)); float a = vis*core*(1.0-smoothstep(0.7,1.0,uT));
  gl_FragColor=vec4(mix(uColor, vec3(1.0), core*0.6), a);} `;
const basicVert = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `;

export class Fx {
  readonly group = new THREE.Group();
  private pos = new Float32Array(MAX_P * 3);
  private vel = new Float32Array(MAX_P * 3);
  private col = new Float32Array(MAX_P * 4);
  private size = new Float32Array(MAX_P);
  private life = new Float32Array(MAX_P);
  private maxLife = new Float32Array(MAX_P);
  private baseSize = new Float32Array(MAX_P);
  private drag = new Float32Array(MAX_P);
  private grav = new Float32Array(MAX_P);
  private cursor = 0;
  private points: THREE.Points;
  private geo: THREE.BufferGeometry;
  private rings: Ring[] = [];
  /** Trail emission from moving cards (called per frame, allocation-free). */
  trail(x: number, y: number, z: number, color: THREE.Color): void {
    const k = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_P;
    this.pos[k * 3] = x + (this.rng() - 0.5) * 0.3; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z + (this.rng() - 0.5) * 0.4;
    this.vel[k * 3] = 0; this.vel[k * 3 + 1] = 0.2; this.vel[k * 3 + 2] = 0;
    this.col[k * 4] = color.r; this.col[k * 4 + 1] = color.g; this.col[k * 4 + 2] = color.b; this.col[k * 4 + 3] = 1;
    this.baseSize[k] = 0.07; this.life[k] = this.maxLife[k] = 0.45; this.drag[k] = 2; this.grav[k] = 0;
  }
  private bolts: Bolt[] = [];
  private slashes: Slash[] = [];
  private rng = createSeededRandom(4242);
  shake = 0;
  hitstop = 0;
  private flashEl: HTMLElement | null;

  constructor(scene: THREE.Scene, private readonly camera: THREE.PerspectiveCamera) {
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(this.geo, new THREE.ShaderMaterial({
      vertexShader: pVert, fragmentShader: pFrag, uniforms: { uScale: { value: 300 } },
      transparent: true, depthWrite: false, blending: THREE.NormalBlending,
    }));
    this.points.frustumCulled = false;
    this.group.add(this.points);
    this.initSpikes();
    scene.add(this.group);
    this.flashEl = document.getElementById('flash');
  }

  setPixelScale(h: number): void {
    (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = h * 0.9;
  }

  emit(at: THREE.Vector3, opts: { count: number; color: string; speed: number; size: number; life: number; up?: number; spread?: number; gravity?: number; drag?: number; jitter?: number }): void {
    const c = new THREE.Color(opts.color);
    for (let i = 0; i < opts.count; i += 1) {
      const k = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_P;
      const j = opts.jitter ?? 0.05;
      this.pos[k * 3] = at.x + (this.rng() - 0.5) * j;
      this.pos[k * 3 + 1] = at.y + (this.rng() - 0.5) * j;
      this.pos[k * 3 + 2] = at.z + (this.rng() - 0.5) * j;
      const th = this.rng() * Math.PI * 2;
      const ph = Math.acos(1 - 2 * this.rng() * (opts.spread ?? 1));
      const sp = opts.speed * (0.3 + this.rng() * 0.7);
      this.vel[k * 3] = Math.sin(ph) * Math.cos(th) * sp;
      this.vel[k * 3 + 1] = Math.abs(Math.cos(ph)) * sp * (opts.up ?? 1) + (opts.up ?? 0) * 0.5;
      this.vel[k * 3 + 2] = Math.sin(ph) * Math.sin(th) * sp;
      const tint = 0.75 + this.rng() * 0.5;
      this.col[k * 4] = c.r * tint;
      this.col[k * 4 + 1] = c.g * tint;
      this.col[k * 4 + 2] = c.b * tint;
      this.col[k * 4 + 3] = 1;
      this.baseSize[k] = opts.size * (0.5 + this.rng());
      this.life[k] = this.maxLife[k] = opts.life * (0.6 + this.rng() * 0.6);
      this.drag[k] = opts.drag ?? 2.2;
      this.grav[k] = opts.gravity ?? -3;
    }
  }

  ring(at: THREE.Vector3, color: string, radius = 1.5, dur = 0.6, flat = true): void {
    const mat = new THREE.ShaderMaterial({ vertexShader: basicVert, fragmentShader: ringFrag, uniforms: { uColor: { value: new THREE.Color(color) }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    if (flat) mesh.rotation.x = -Math.PI / 2;
    else mesh.lookAt(this.camera.position);
    mesh.position.copy(at);
    mesh.scale.setScalar(0.1);
    this.group.add(mesh);
    this.rings.push({ mesh, life: 0, max: dur, grow: radius, mat });
  }

  slash(at: THREE.Vector3, color: string, angle: number): void {
    const mat = new THREE.ShaderMaterial({ vertexShader: basicVert, fragmentShader: slashFrag, uniforms: { uColor: { value: new THREE.Color(color) }, uT: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide });
    // curved ribbon
    const segs = 24;
    const geo = new THREE.PlaneGeometry(1, 1, segs, 1);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const u = p.getX(i) + 0.5;
      const v = p.getY(i);
      const a = (u - 0.5) * 2.2;
      const r = 1.1 + v * 0.22 * Math.sin(u * Math.PI);
      p.setXYZ(i, Math.sin(a) * r, Math.cos(a) * r - 0.9, 0);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(at);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = angle;
    this.group.add(mesh);
    this.slashes.push({ mesh, life: 0, max: 0.32, mat });
  }

  bolt(from: THREE.Vector3, to: THREE.Vector3, color: string, dur = 0.35): void {
    const pts: THREE.Vector3[] = [];
    const n = 16;
    for (let i = 0; i <= n; i += 1) {
      const t = i / n;
      const p = from.clone().lerp(to, t);
      if (i > 0 && i < n) p.add(new THREE.Vector3((this.rng() - 0.5) * 0.6, (this.rng() - 0.5) * 0.6, (this.rng() - 0.5) * 0.6).multiplyScalar(Math.sin(Math.PI * t) * 1.4));
      pts.push(p);
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: new THREE.Color(color), transparent: true, blending: THREE.NormalBlending, depthWrite: false }));
    this.group.add(line);
    this.bolts.push({ line, life: 0, max: dur });
  }

  flash(color: string, strength = 0.5): void {
    if (!this.flashEl) return;
    this.flashEl.style.transition = 'none';
    this.flashEl.style.background = `radial-gradient(circle at 50% 45%, transparent 20%, ${color} 100%)`;
    this.flashEl.style.opacity = String(strength);
    void this.flashEl.offsetWidth;
    this.flashEl.style.transition = 'opacity 0.6s ease-out';
    this.flashEl.style.opacity = '0';
  }

  addShake(amount: number): void {
    this.shake = Math.min(1, this.shake + amount);
  }

  /** Anticipation: particles spawned on a ring that rush inward to the target. */
  suction(at: THREE.Vector3, color: string, count = 40, radius = 1.1, dur = 0.14): void {
    const c = new THREE.Color(color);
    for (let i = 0; i < count; i += 1) {
      const k = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_P;
      const a = this.rng() * Math.PI * 2;
      const r = radius * (0.7 + this.rng() * 0.5);
      this.pos[k * 3] = at.x + Math.cos(a) * r;
      this.pos[k * 3 + 1] = at.y + 0.1 + this.rng() * 0.4;
      this.pos[k * 3 + 2] = at.z + Math.sin(a) * r;
      this.vel[k * 3] = (-Math.cos(a) * r) / dur;
      this.vel[k * 3 + 1] = -0.4 / dur * 0.2;
      this.vel[k * 3 + 2] = (-Math.sin(a) * r) / dur;
      this.col[k * 4] = c.r; this.col[k * 4 + 1] = c.g; this.col[k * 4 + 2] = c.b; this.col[k * 4 + 3] = 1;
      this.baseSize[k] = 0.08 + this.rng() * 0.06;
      this.life[k] = this.maxLife[k] = dur;
      this.drag[k] = 0;
      this.grav[k] = 0;
    }
  }

  /** Vertical light column (recruit / summon topology). */
  column(at: THREE.Vector3, color: string, height = 2.4, dur = 0.7): void {
    const mat = new THREE.ShaderMaterial({
      vertexShader: basicVert,
      fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uT;
        void main(){ float fade = (1.0 - vUv.y) * (1.0 - vUv.y); float edge = pow(max(0.0001, sin(vUv.x * 3.14159)), 6.0);
          float body = (0.25 + edge * 0.75) * fade; float life = smoothstep(0.0, 0.15, uT) * (1.0 - smoothstep(0.45, 1.0, uT));
          float a = body * life; gl_FragColor = vec4(mix(uColor, vec3(1.0), edge * fade * 0.5), a * 0.85); }`,
      uniforms: { uColor: { value: new THREE.Color(color) }, uT: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
    });
    const geo = new THREE.CylinderGeometry(0.55, 0.62, height, 24, 1, true);
    geo.translate(0, height / 2, 0);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(at);
    this.group.add(mesh);
    this.rings.push({ mesh, life: 0, max: dur, grow: -1, mat });
  }

  /** Vertical shard spray (defeat topology: angular, not circular). */
  shards(at: THREE.Vector3, color: string, count = 14): void {
    this.emit(at, { count, color, speed: 7, size: 0.22, life: 0.45, spread: 0.25, up: 1.6, gravity: -14, drag: 1 });
  }

  embers(at: THREE.Vector3, color: string): void {
    this.emit(at, { count: 26, color, speed: 0.8, size: 0.07, life: 1.6, up: 1.2, gravity: 0.7, drag: 1.2, jitter: 0.9 });
  }

  // ---- composite effects ----

  private queued: { t: number; fn: () => void }[] = [];
  private clock = 0;
  private later(delay: number, fn: () => void): void { this.queued.push({ t: this.clock + delay, fn }); }

  /** 5-beat defeat: suction (anticipation) → hold → slash + shards + shockwave (impact) → embers (aftermath). */
  defeatBurst(at: THREE.Vector3, color: string): void {
    const p = at.clone();
    this.suction(p.clone().setY(0.2), '#ffe2b0', 36, 1.0, 0.12);
    this.later(0.12, () => {
      this.hitstop = Math.max(this.hitstop, 0.08);
      this.slash(p.clone().setY(0.4), color, -0.6 + this.rng() * 0.3);
      this.slash(p.clone().setY(0.42), '#ffffff', 2.3 + this.rng() * 0.3);
      this.ring(p.clone().setY(0.03), color, 1.9, 0.5);
      this.shards(p.clone().setY(0.3), color, 18);
      this.emit(p.clone().setY(0.3), { count: 60, color, speed: 5, size: 0.11, life: 0.6, spread: 0.6, up: 1, gravity: -6 });
      this.emit(p.clone().setY(0.3), { count: 16, color: '#ffffff', speed: 2.5, size: 0.2, life: 0.22 });
      this.addShake(0.35);
    });
    this.later(0.45, () => this.embers(p.clone().setY(0.15), color));
  }

  recruitBurst(at: THREE.Vector3, color: string): void {
    this.column(at.clone().setY(0.02), color, 2.6, 0.75);
    this.emit(at.clone().setY(0.2), { count: 60, color, speed: 2.4, size: 0.1, life: 0.9, up: 2.5, gravity: 2, spread: 0.4 });
  }

  // ---- spikes: angular, ink-outlined ice crystals and flame tongues, drawn as two instanced meshes ----
  private static readonly MAX_SPIKES = 96;
  private spikes: { pos: THREE.Vector3; rot: THREE.Quaternion; fill: THREE.Color; ink: THREE.Color; life: number; max: number; grow: number; target: number; rise: number }[] = [];
  private spikeFill!: THREE.InstancedMesh;
  private spikeInk!: THREE.InstancedMesh;
  private sM = new THREE.Matrix4();
  private sS = new THREE.Vector3();
  private sE = new THREE.Euler();
  private static readonly ICE = new THREE.Color('#e4f9ff');
  private static readonly ICE_INK = new THREE.Color('#16303f');
  private static readonly FIRE = ['#ffd23f', '#ff8a1a', '#ff4a1a'].map((c) => new THREE.Color(c));
  private static readonly FIRE_INK = new THREE.Color('#2a0d06');

  private initSpikes(): void {
    const geo = new THREE.OctahedronGeometry(0.5, 0);
    const mk = (side: THREE.Side) => {
      const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', side, toneMapped: false }), Fx.MAX_SPIKES);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, new THREE.Color());
      m.count = 0;
      m.frustumCulled = false;
      this.group.add(m);
      return m;
    };
    this.spikeFill = mk(THREE.FrontSide);
    this.spikeInk = mk(THREE.BackSide);
  }

  private addSpike(pos: THREE.Vector3, tilt: number, fill: THREE.Color, ink: THREE.Color, o: { life: number; max: number; grow: number; target: number; rise: number }): void {
    if (this.spikes.length >= Fx.MAX_SPIKES) this.spikes.shift();
    this.sE.set((this.rng() - 0.5) * tilt, this.rng() * Math.PI, (this.rng() - 0.5) * tilt);
    this.spikes.push({ pos, rot: new THREE.Quaternion().setFromEuler(this.sE), fill, ink, ...o });
  }

  /** Comic flame tongues in three fire tones that shoot up, lick and burn out. */
  private flames(at: THREE.Vector3, n = 10): void {
    for (let i = 0; i < n; i += 1) {
      const a = this.rng() * Math.PI * 2;
      const r = this.rng() * 0.55;
      this.addSpike(new THREE.Vector3(at.x + Math.cos(a) * r * 0.7, 0.15, at.z + Math.sin(a) * r), 0.6, Fx.FIRE[i % 3], Fx.FIRE_INK,
        { life: -i * 0.04, max: 0.7 + this.rng() * 0.3, grow: 0.12, target: 0.45 + this.rng() * 0.4, rise: 1.2 + this.rng() * 0.8 });
    }
  }

  /** Frost crust over a card slot: a cluster of ice spikes plus cold mist. */
  frost(at: THREE.Vector3, delay = 0): void {
    this.later(delay, () => {
      const n = 9;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + this.rng() * 0.6;
        const r = 0.15 + this.rng() * 0.5;
        this.addSpike(new THREE.Vector3(at.x + Math.cos(a) * r * 0.7, 0.2, at.z + Math.sin(a) * r), 0.9, Fx.ICE, Fx.ICE_INK,
          { life: -i * 0.035, max: 1.25, grow: 0.22, target: 0.6 + this.rng() * 0.45, rise: 0 });
      }
      this.ring(at.clone().setY(0.14), '#9fe8ff', 1.4, 0.55);
      this.emit(at.clone().setY(0.25), { count: 26, color: '#e8fbff', speed: 0.9, size: 0.12, life: 1.1, up: 0.6, gravity: 0.2, drag: 1.5, jitter: 1.1 });
    });
  }

  private updateSpikes(dt: number): void {
    let k = 0;
    for (let i = this.spikes.length - 1; i >= 0; i -= 1) {
      const c = this.spikes[i];
      c.life += dt;
      if (c.life >= c.max) { this.spikes.splice(i, 1); continue; }
      if (c.life < 0) continue;
      const grow = Math.min(1, c.life / c.grow);
      const melt = Math.max(0.001, 1 - Math.max(0, (c.life - c.max * 0.6) / (c.max * 0.4)));
      if (c.rise) c.pos.y += c.rise * dt;
      this.sS.set(c.target * 0.55, c.target * (0.2 + 1.3 * (1 - (1 - grow) ** 3)), c.target * 0.55).multiplyScalar(melt);
      this.sM.compose(c.pos, c.rot, this.sS);
      this.spikeFill.setMatrixAt(k, this.sM);
      this.spikeFill.setColorAt(k, c.fill);
      this.sM.compose(c.pos, c.rot, this.sS.multiplyScalar(1.12));
      this.spikeInk.setMatrixAt(k, this.sM);
      this.spikeInk.setColorAt(k, c.ink);
      k += 1;
    }
    for (const m of [this.spikeFill, this.spikeInk]) {
      m.count = k;
      m.visible = k > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  /** Ice cracking open: shard spray, a ring and slow-rising steam. */
  thawBurst(at: THREE.Vector3): void {
    const p = at.clone().setY(0.25);
    this.ring(at.clone().setY(0.14), '#bff0ff', 1.6, 0.45);
    this.shards(p, '#d8f6ff', 18);
    this.emit(p, { count: 20, color: '#ffffff', speed: 3.5, size: 0.09, life: 0.4, spread: 0.6 });
    this.later(0.12, () => this.emit(p, { count: 30, color: '#f2f5f8', speed: 0.5, size: 0.32, life: 1.4, up: 1, gravity: 1.1, drag: 1.2, jitter: 0.9 }));
  }

  /** Master Strike deflected: bolts hit a shield and glance off sideways. */
  shieldBlock(from: THREE.Vector3, at: THREE.Vector3): void {
    this.bolt(from, at, '#ff3d3d', 0.4);
    this.later(0.1, () => {
      this.ring(at, '#ffd23f', 2.2, 0.6, false);
      this.ring(at, '#ffffff', 1.3, 0.35, false);
      for (let i = 0; i < 3; i += 1) {
        const out = at.clone().add(new THREE.Vector3((i - 1) * 2.4, 0.8 + this.rng() * 0.6, -0.6 - this.rng()));
        this.bolt(at, out, '#ffd23f', 0.35);
      }
      this.emit(at, { count: 50, color: '#ffe680', speed: 5, size: 0.11, life: 0.55, spread: 0.7 });
      this.hitstop = Math.max(this.hitstop, 0.06);
    });
  }

  /** A card settling on the street: low puff of dust. */
  dust(at: THREE.Vector3): void {
    this.ring(at.clone().setY(0.03), '#c9b28a', 1.1, 0.4);
    this.emit(at.clone().setY(0.08), { count: 22, color: '#d8c7a6', speed: 1.6, size: 0.13, life: 0.6, spread: 0.12, up: 0.25, gravity: 0.3, drag: 3 });
  }

  /** Fire consuming a card: a short flame column, licks of fire and embers. */
  burn(at: THREE.Vector3): void {
    this.flames(at, 11);
    this.ring(at.clone().setY(0.12), '#ff7a1a', 1.5, 0.5);
    this.emit(at.clone().setY(0.15), { count: 60, color: '#ffb02e', speed: 1.4, size: 0.24, life: 0.8, up: 2.2, gravity: 2.2, drag: 1.6, jitter: 0.8 });
    this.emit(at.clone().setY(0.15), { count: 30, color: '#ff3d1a', speed: 1, size: 0.12, life: 0.7, up: 1.8, gravity: 1.6, jitter: 0.6 });
    this.later(0.35, () => this.embers(at.clone().setY(0.2), '#ff8a2d'));
  }

  update(dt: number): void {
    this.updateSpikes(dt);
    const n = MAX_P;
    for (let k = 0; k < n; k += 1) {
      if (this.life[k] <= 0) { this.size[k] = 0; continue; }
      this.life[k] -= dt;
      const t = Math.max(0, this.life[k] / this.maxLife[k]);
      const d = Math.exp(-this.drag[k] * dt);
      this.vel[k * 3] *= d;
      this.vel[k * 3 + 1] = this.vel[k * 3 + 1] * d + this.grav[k] * dt;
      this.vel[k * 3 + 2] *= d;
      this.pos[k * 3] += this.vel[k * 3] * dt;
      this.pos[k * 3 + 1] += this.vel[k * 3 + 1] * dt;
      this.pos[k * 3 + 2] += this.vel[k * 3 + 2] * dt;
      this.col[k * 4 + 3] = t;
      this.size[k] = this.baseSize[k] * (0.4 + 0.6 * t);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;

    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i];
      r.life += dt;
      const t = Math.min(1, r.life / r.max);
      r.mat.uniforms.uT.value = t;
      if (r.grow > 0) r.mesh.scale.setScalar(0.1 + (1 - Math.pow(1 - t, 3)) * r.grow);
      else r.mesh.scale.set(1 + t * 0.15, 0.6 + Math.min(1, t * 3) * 0.4, 1 + t * 0.15);
      if (t >= 1) { r.mesh.removeFromParent(); r.mesh.geometry.dispose(); r.mat.dispose(); this.rings.splice(i, 1); }
    }
    for (let i = this.slashes.length - 1; i >= 0; i -= 1) {
      const s = this.slashes[i];
      s.life += dt;
      const t = Math.min(1, s.life / s.max);
      s.mat.uniforms.uT.value = t;
      if (t >= 1) { s.mesh.removeFromParent(); s.mesh.geometry.dispose(); s.mat.dispose(); this.slashes.splice(i, 1); }
    }
    for (let i = this.bolts.length - 1; i >= 0; i -= 1) {
      const b = this.bolts[i];
      b.life += dt;
      const t = b.life / b.max;
      (b.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, 1 - t) * (Math.sin(b.life * 80) > 0 ? 1 : 0.4);
      if (t >= 1) { b.line.removeFromParent(); b.line.geometry.dispose(); (b.line.material as THREE.Material).dispose(); this.bolts.splice(i, 1); }
    }
    this.clock += dt;
    for (let i = this.queued.length - 1; i >= 0; i -= 1) {
      if (this.queued[i].t <= this.clock) this.queued.splice(i, 1)[0].fn();
    }
    this.shake = Math.max(0, this.shake - dt * 1.8);
    this.hitstop = Math.max(0, this.hitstop - dt);
  }
}
