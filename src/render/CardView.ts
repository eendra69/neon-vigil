import * as THREE from 'three';
import type { CardDef } from '../game/cards';
import { backTexture, cardTexture } from './CardArt';

export const CARD_W = 1;
export const CARD_H = 1.4;

function roundedRectGeometry(w: number, h: number, r: number): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ShapeGeometry(s, 6);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    uv.setXY(i, (pos.getX(i) - x) / w, (pos.getY(i) - y) / h);
  }
  return g;
}

const FRONT_GEO = roundedRectGeometry(CARD_W, CARD_H, 0.07);
const BACK_GEO = FRONT_GEO.clone().rotateY(Math.PI);
const GLOW_GEO = new THREE.PlaneGeometry(CARD_W * 1.5, CARD_H * 1.38);

const DISSOLVE_NOISE = /* glsl */ `
  float nvHash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float nvNoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(nvHash(i),nvHash(i+vec2(1,0)),f.x), mix(nvHash(i+vec2(0,1)),nvHash(i+vec2(1,1)),f.x), f.y); }
  float nvFbm(vec2 p){ float v=0.0, a=0.5; for(int k=0;k<4;k++){ v+=a*nvNoise(p); p*=2.03; a*=0.5; } return v; }
`;

function patchDissolve(mat: THREE.Material, uniforms: { uDissolve: { value: number }; uEdge: { value: THREE.Color }; uFoil: { value: number }; uTime: { value: number } }, lit: boolean): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDissolve = uniforms.uDissolve;
    shader.uniforms.uEdge = uniforms.uEdge;
    shader.uniforms.uFoil = uniforms.uFoil;
    shader.uniforms.uTime = uniforms.uTime;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uDissolve;\nuniform vec3 uEdge;\nuniform float uFoil;\nuniform float uTime;\n${DISSOLVE_NOISE}`)
      .replace(
        lit ? '#include <emissivemap_fragment>' : '#include <map_fragment>',
        `${lit ? '#include <emissivemap_fragment>' : '#include <map_fragment>'}
        float nvN = nvFbm(vMapUv * vec2(7.0, 9.8));
        float nvCut = uDissolve * 1.15 - 0.075;
        if (uDissolve > 0.001 && nvN < nvCut) discard;
        float nvEdge = uDissolve > 0.001 ? 1.0 - smoothstep(0.0, 0.07, nvN - nvCut) : 0.0;
        ${lit ? 'totalEmissiveRadiance += uEdge * nvEdge * 6.0;' : 'diffuseColor.rgb += uEdge * nvEdge * 3.0;'}
        if (uFoil > 0.001) {
          // holographic foil: diagonal sweeping band + fine prismatic grain, strongest on bright inks
          float fd = vMapUv.x * 0.8 + vMapUv.y * 0.55 - fract(uTime * 0.18) * 2.2 + 0.3;
          float band = exp(-fd * fd * 60.0);
          float grain = nvNoise(vMapUv * vec2(90.0, 120.0));
          vec3 prism = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + vMapUv.y * 1.6 + vMapUv.x * 0.7 + uTime * 0.05));
          float luma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          vec3 foil = prism * (band * 0.75 + grain * 0.07 * (0.4 + luma)) * uFoil;
          ${lit ? 'totalEmissiveRadiance += foil * 1.4;' : 'diffuseColor.rgb += foil;'}
        }
        `,
      );
  };
  mat.customProgramCacheKey = () => `nv-dissolve-foil-${lit}`;
}

function foilFor(def: CardDef): number {
  if (def.kind === 'mastermind' || def.kind === 'tactic') return 0.35;
  if (def.kind === 'hero' && def.cost >= 6) return 0.55;
  if (def.kind === 'hero' && def.cost >= 5) return 0.3;
  return 0;
}

const glowVert = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const glowFrag = /* glsl */ `
  varying vec2 vUv; uniform vec3 uColor; uniform float uIntensity; uniform float uTime;
  float sdRound(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r; }
  void main(){
    vec2 p=(vUv-0.5)*vec2(1.5,1.38*1.4);
    float d=sdRound(p, vec2(0.5,0.7), 0.07);
    float g = exp(-max(d,0.0)*18.0) * step(-0.02, d);
    float rim = exp(-abs(d)*60.0);
    float pulse = 0.75 + 0.25*sin(uTime*4.0);
    float a = (g*0.55 + rim*0.9) * uIntensity * pulse;
    gl_FragColor = vec4(uColor, min(1.0, a));
  }`;

export interface Placement {
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: number;
}

interface Segment extends Placement {
  dur: number;
  arc: number;
  hold: number;
  ease: 'inOut' | 'out' | 'back';
}

const tmpV = new THREE.Vector3();
const FACE_UP_WORLD = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const UP_WORLD = new THREE.Vector3(0, 1, 0);
const UP_SCREEN = new THREE.Vector3(0, 1, 0);

export class CardView {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly front: THREE.Mesh;
  readonly back: THREE.Mesh;
  readonly glow: THREE.Mesh;
  readonly glowUniforms = { uColor: { value: new THREE.Color('#ffffff') }, uIntensity: { value: 0 }, uTime: { value: 0 } };
  readonly uniforms = { uDissolve: { value: 0 }, uEdge: { value: new THREE.Color('#ff7a2d') }, uFoil: { value: 0 }, uTime: this.glowUniforms.uTime };
  /** Resting foil strength (rare cards); hover adds on top. */
  foilBase = 0;
  def: CardDef;
  glowTarget = 0;
  hover = 0;
  hoverTarget = 0;
  dissolving = 0;
  dissolveSpeed = 0;
  fading = 0;
  removeWhenDone = false;
  dead = false;
  zoneKey = '';
  private segs: Segment[] = [];
  private segT = 0;
  private from: Placement;
  private holdLeft = 0;
  private opacity = 1;

  constructor(readonly uid: number, def: CardDef, readonly layer: 'world' | 'overlay') {
    this.def = def;
    this.foilBase = foilFor(def);
    const lit = layer === 'world';
    const frontMat = lit
      ? new THREE.MeshStandardMaterial({ map: cardTexture(def), emissiveMap: cardTexture(def), emissive: new THREE.Color(0.18, 0.18, 0.18), roughness: 0.8, metalness: 0, transparent: true })
      : new THREE.MeshBasicMaterial({ map: cardTexture(def), transparent: true });
    patchDissolve(frontMat, this.uniforms, lit);
    const backMat = lit
      ? new THREE.MeshStandardMaterial({ map: backTexture(), emissiveMap: backTexture(), emissive: new THREE.Color(0.15, 0.15, 0.15), roughness: 0.8, metalness: 0, transparent: true })
      : new THREE.MeshBasicMaterial({ map: backTexture(), transparent: true });
    this.front = new THREE.Mesh(FRONT_GEO, frontMat);
    this.back = new THREE.Mesh(BACK_GEO, backMat);
    this.front.position.z = 0.004;
    this.back.position.z = -0.004;
    this.glow = new THREE.Mesh(GLOW_GEO, new THREE.ShaderMaterial({
      vertexShader: glowVert, fragmentShader: glowFrag, uniforms: this.glowUniforms,
      transparent: true, blending: THREE.NormalBlending, depthWrite: false,
    }));
    this.glow.position.z = -0.012;
    this.glow.visible = false;
    if (lit) {
      this.front.castShadow = true;
      this.back.castShadow = false;
    }
    this.body.add(this.glow, this.back, this.front);
    this.group.add(this.body);
    this.front.userData.cardView = this;
    this.back.userData.cardView = this;
    this.from = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), scale: 1 };
  }

  setDef(def: CardDef): void {
    if (def === this.def) return;
    this.def = def;
    this.foilBase = foilFor(def);
    const m = this.front.material as THREE.MeshStandardMaterial;
    m.map = cardTexture(def);
    if ('emissiveMap' in m) m.emissiveMap = cardTexture(def);
    m.needsUpdate = true;
  }

  snap(p: Placement): void {
    this.segs.length = 0;
    this.group.position.copy(p.pos);
    this.group.quaternion.copy(p.quat);
    this.group.scale.setScalar(p.scale);
  }

  get busy(): boolean {
    return this.segs.length > 0 || this.holdLeft > 0;
  }

  /** Replace current motion with a path. */
  path(points: (Placement & Partial<Pick<Segment, 'dur' | 'arc' | 'hold' | 'ease'>>)[], append = false): void {
    if (!append) {
      this.segs.length = 0;
      this.segT = 0;
      this.holdLeft = 0;
      this.captureFrom();
    }
    for (const p of points) {
      this.segs.push({ pos: p.pos.clone(), quat: p.quat.clone(), scale: p.scale, dur: p.dur ?? 0.45, arc: p.arc ?? 0, hold: p.hold ?? 0, ease: p.ease ?? 'inOut' });
    }
  }

  /** Move to a placement if it differs from the final target. */
  goTo(p: Placement, dur = 0.42, arc = 0, ease: Segment['ease'] = 'inOut'): void {
    const last = this.segs[this.segs.length - 1];
    const ref = last ?? { pos: this.group.position, quat: this.group.quaternion, scale: this.group.scale.x };
    if (ref.pos.distanceToSquared(p.pos) < 1e-6 && ref.quat.angleTo(p.quat) < 1e-3 && Math.abs(ref.scale - p.scale) < 1e-4) return;
    if (!last && this.holdLeft > 0) {
      this.path([{ ...p, dur, arc, ease }], true);
      return;
    }
    if (last && (this.segs.length > 1 || this.holdLeft > 0)) {
      // let scripted sequences finish, then settle at the new target
      last.pos.copy(p.pos);
      last.quat.copy(p.quat);
      last.scale = p.scale;
      return;
    }
    this.path([{ ...p, dur, arc, ease }]);
  }

  private captureFrom(): void {
    this.from.pos.copy(this.group.position);
    this.from.quat.copy(this.group.quaternion);
    this.from.scale = this.group.scale.x;
  }

  dissolve(color: string, speed = 1.4): void {
    this.uniforms.uEdge.value.set(color);
    this.dissolveSpeed = speed;
    this.removeWhenDone = true;
    this.glowTarget = 0;
  }

  fadeOut(speed = 3): void {
    this.fading = speed;
    this.removeWhenDone = true;
  }

  update(dt: number, time: number): void {
    this.glowUniforms.uTime.value = time;
    // motion
    if (this.holdLeft > 0) {
      this.holdLeft -= dt;
      if (this.holdLeft <= 0) this.captureFrom();
    } else if (this.segs.length) {
      const s = this.segs[0];
      this.segT = Math.min(1, this.segT + dt / Math.max(0.001, s.dur));
      const t = this.segT;
      const e = s.ease === 'out' ? 1 - Math.pow(1 - t, 3) : s.ease === 'back' ? backOut(t) : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.group.position.lerpVectors(this.from.pos, s.pos, e);
      if (s.arc) {
        tmpV.copy(this.layer === 'world' ? UP_WORLD : UP_SCREEN).multiplyScalar(Math.sin(Math.PI * t) * s.arc);
        this.group.position.add(tmpV);
      }
      this.group.quaternion.slerpQuaternions(this.from.quat, s.quat, Math.min(1, e));
      this.group.scale.setScalar(THREE.MathUtils.lerp(this.from.scale, s.scale, e));
      if (this.segT >= 1) {
        this.segs.shift();
        this.segT = 0;
        this.holdLeft = s.hold;
        this.captureFrom();
      }
    }
    // Skip the back-face draw call while the card is settled face-up.
    const faceUp = this.layer === 'overlay' ? this.group.quaternion.w > 0.99 : this.group.quaternion.angleTo(FACE_UP_WORLD) < 0.05;
    this.back.visible = this.busy || !faceUp;
    // hover lift (local)
    this.hover += (this.hoverTarget - this.hover) * Math.min(1, dt * 14);
    if (this.layer === 'overlay') {
      this.body.position.y = this.hover * 0.28;
      this.body.scale.setScalar(1 + this.hover * 0.18);
      this.body.position.z = this.hover * 5;
    } else {
      this.body.position.z = this.hover * 0.12 + Math.min(1, this.glowUniforms.uIntensity.value) * 0.07;
      this.body.scale.setScalar(1 + this.hover * 0.06);
    }
    const foilT = Math.min(1, this.foilBase + this.hover * 0.8);
    this.uniforms.uFoil.value += (foilT - this.uniforms.uFoil.value) * Math.min(1, dt * 10);
    // glow
    const gi = this.glowUniforms.uIntensity;
    gi.value += (this.glowTarget - gi.value) * Math.min(1, dt * 8);
    this.glow.visible = gi.value > 0.02;
    // dissolve / fade
    if (this.dissolveSpeed > 0) {
      this.uniforms.uDissolve.value = Math.min(1, this.uniforms.uDissolve.value + dt * this.dissolveSpeed);
      if (this.uniforms.uDissolve.value >= 1 && this.removeWhenDone) this.dead = true;
    }
    if (this.fading > 0) {
      this.opacity = Math.max(0, this.opacity - dt * this.fading);
      this.setOpacity(this.opacity);
      if (this.opacity <= 0 && this.removeWhenDone) this.dead = true;
    }
  }

  setOpacity(o: number): void {
    for (const m of [this.front.material, this.back.material] as THREE.Material[]) m.opacity = o;
  }

  dispose(): void {
    (this.front.material as THREE.Material).dispose();
    (this.back.material as THREE.Material).dispose();
    (this.glow.material as THREE.Material).dispose();
    this.group.removeFromParent();
  }
}

function backOut(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export { roundedRectGeometry };
