import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Loop } from '../core/Loop';
import { createRenderer } from '../core/Renderer';
import { AudioSystem } from '../systems/AudioSystem';
import { Environment, countBadge, createPad, refreshLabels, type Pad } from '../render/Environment';
import { CardView, CARD_H, CARD_W, type Placement } from '../render/CardView';
import { Fx } from '../render/Fx';
import { ComicFx } from '../render/ComicFx';
import { backTexture, loadCardArt, loadFonts, refreshCardTextures, setMaxAnisotropy, cardTexture, setCardTextureScale } from '../render/CardArt';
import { Hud, type Inspectable, type Outcome, type TableOptions } from '../ui/Hud';
import {
  CITY_NAMES, FACTION_INFO, TOKEN_INFO, SIDEKICK, SUPPORT, STRIKE, TWIST, cardCost, type CardDef,
} from './cards';
import { evilWarning, mastermind as mastermindDef, scheme as schemeDef } from './masterminds';
import { HEROES_BY_ID, heroSet } from './heroes';
import {
  botStep, canPlayCard, canFightMastermind, canFightMinion, canFightVillain, canRecover, canRecruitHQ, doSpecial, drainEvents, endTurn,
  fightBudget, fightMastermind, fightMinion, fightVillain, mastermindBlocked, mastermindStrength, newGame, playAll, playCard,
  randomSetup, recover, recruitBudget, strikesFaceUp, recruitHQ, recruitSidekick, recruitSupport, resolveChoice, resolvePrompt, shieldsLeft, soloScore,
  debugAddToHand, teamTriggers, powerTriggers, totalVP, unfreeze, unfreezeCost, villainStrength,
  type CardInst, type GameEvent, type GameState, type PlayerState, type Seat, type Setup,
} from './rules';

/** AI rivals by table size. Seat 0 is always the human on this device. */
const RIVALS: Record<1 | 2, Seat[]> = {
  1: [{ name: 'Kestrel', ai: true, style: 'balanced' }],
  2: [{ name: 'Kestrel', ai: true, style: 'hero' }, { name: 'Mako', ai: true, style: 'hunter' }],
};

interface Chip { text: string; color: string; bg: string }

interface Slot { x: number; z: number; s: number }
interface Layout {
  portrait: boolean;
  city: Slot[]; hq: Slot[];
  villainDeck: Slot; heroDeck: Slot; escape: Slot; mastermind: Slot; scheme: Slot; support: Slot; sidekick: Slot;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  elevation: number;
}

const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const FLAT_DOWN = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, Math.PI));
const IDENT = new THREE.Quaternion();
const OVERLAY_BACK = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0));

function landscapeLayout(): Layout {
  const city = [0, 1, 2, 3, 4].map((i) => ({ x: 2.6 - 1.3 * i, z: -0.9, s: 1 }));
  const hq = [0, 1, 2, 3, 4].map((i) => ({ x: -2.6 + 1.3 * i, z: 0.95, s: 1 }));
  return {
    portrait: false, city, hq,
    villainDeck: { x: 4.15, z: -0.9, s: 1 }, heroDeck: { x: 4.15, z: 0.95, s: 1 },
    escape: { x: -4.15, z: -0.9, s: 1 }, scheme: { x: -4.15, z: 0.95, s: 1 },
    mastermind: { x: -5.85, z: 0.02, s: 1.3 },
    support: { x: 5.5, z: 0.95, s: 1 }, sidekick: { x: 5.5, z: -0.9, s: 1 },
    bounds: { minX: -6.6, maxX: 6.15, minZ: -1.75, maxZ: 2.05 },
    elevation: 62,
  };
}

function portraitLayout(): Layout {
  const city = [0, 1, 2, 3, 4].map((i) => ({ x: 2.6 - 1.3 * i, z: -1.0, s: 1 }));
  const hq = [0, 1, 2, 3, 4].map((i) => ({ x: -2.6 + 1.3 * i, z: 0.95, s: 1 }));
  return {
    portrait: true, city, hq,
    villainDeck: { x: 2.6, z: -2.95, s: 1 }, sidekick: { x: 1.3, z: -2.95, s: 1 }, scheme: { x: 0, z: -2.95, s: 1 },
    mastermind: { x: -1.3, z: -2.95, s: 1.08 }, escape: { x: -2.6, z: -2.95, s: 1 },
    support: { x: 1.3, z: 2.9, s: 1 }, heroDeck: { x: 2.6, z: 2.9, s: 1 },
    bounds: { minX: -3.3, maxX: 3.3, minZ: -3.85, maxZ: 3.75 },
    elevation: 72,
  };
}

interface Metrics { W: number; H: number; cw: number; ch: number; handY: number; handTop: number; barBottom: number; barH: number; playedY: number; playedScale: number; portrait: boolean; boardTop: number; boardBottom: number }

type Target =
  | { kind: 'hand'; uid: number }
  | { kind: 'played'; uid: number }
  | { kind: 'city'; index: number }
  | { kind: 'hq'; index: number }
  | { kind: 'mastermind' } | { kind: 'minion' } | { kind: 'scheme' } | { kind: 'support' } | { kind: 'sidekick' }
  | { kind: 'villainDeck' } | { kind: 'heroDeck' } | { kind: 'escape' };

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
  private overlay = new THREE.Scene();
  private ortho = (() => { const c = new THREE.OrthographicCamera(0, 1, 1, 0, 0.1, 3000); c.position.z = 1000; return c; })();
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private grade: ShaderPass;
  private env: Environment;
  private fx: Fx;
  private audio = new AudioSystem();
  private hud: Hud;
  private loop: Loop;
  private g: GameState | null = null;
  private views = new Map<number, CardView>();
  private staticViews: Record<'mastermind' | 'scheme' | 'support' | 'sidekick', CardView>;
  private stacks: Record<'villainDeck' | 'heroDeck', ReturnType<Game['makeStack']>>;
  private cityPads: Pad[] = [];
  private hqPads: Pad[] = [];
  private miscPads: Pad[] = [];
  private badgeSprites = new Map<number, { sprite: THREE.Sprite; key: string }>();
  private layout: Layout = landscapeLayout();
  private m!: Metrics;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private hovered: CardView | null = null;
  private pressTimer = 0;
  private pressTarget: Target | null = null;
  private pressStart = { x: 0, y: 0 };
  private longPressed = false;
  private pressAt = 0;
  private time = 0;
  private seqUntil = 0;
  private scheduled: { at: number; fn: () => void }[] = [];
  private fates = new Map<number, string>();
  private revealUids = new Set<number>();
  private frame = 0;
  private fps = 60;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private lowFpsTime = 0;
  private dprCap = 2;
  private pausedForScreenshot = false;
  private _reducedMotion = false;
  private get reducedMotion(): boolean { return this._reducedMotion; }
  private set reducedMotion(v: boolean) { this._reducedMotion = v; if (this.comic) this.comic.reducedMotion = v; }
  private comic!: ComicFx;
  /** Last city index per villain uid, to spot villains sliding along the street. */
  private cityIdx = new Map<number, number>();
  private paused = false;
  private screen: 'loading' | 'title' | 'play' | 'end' = 'loading';
  private hard = false;
  private lastSetup: Partial<Setup> | null = null;
  private rulebook = false;
  private table: TableOptions = { rivals: 0, finalBlow: false };
  /** Rivals' turns run faster (button on the rival-turn pill). */
  private fast = false;
  /** Earliest time the next AI step may run. */
  private aiAt = 0;
  /** Highest "Evil wins soon" level already announced this run (0 = none). */
  private evilLevel = 0;
  private seed = Date.now() % 100000;
  private camBase = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private lastW = 0;
  private lastH = 0;
  private quality: 'high' | 'low';
  private lastAtk = 0;
  private lastRec = 0;
  private titleOrbit = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = createRenderer(canvas);
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    setMaxAnisotropy(this.renderer.capabilities.getMaxAnisotropy());
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    this.quality = coarse || Math.min(window.innerWidth, window.innerHeight) < 600 ? 'low' : 'high';
    if (this.quality === 'low') setCardTextureScale(0.75);
    this.env = new Environment(this.scene, this.quality);
    this.fx = new Fx(this.scene, this.camera);
    this.comic = new ComicFx(document.getElementById('app')!);

    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: this.quality === 'high' ? 4 : 2 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.12, 0.3, 1.6);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    // Display-space grade: gentle S-curve, a little extra saturation, soft vignette and a fine print grain.
    this.grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uAspect: { value: 1 }, uVig: { value: 0.38 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uAspect; uniform float uVig; varying vec2 vUv;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec4 t = texture2D(tDiffuse, vUv);
          vec3 c = clamp(t.rgb, 0.0, 1.0);
          c = mix(c, c * c * (3.0 - 2.0 * c), 0.18);
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          c = mix(vec3(l), c, 1.08);
          vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
          float v = smoothstep(0.35, 1.05, length(q) / max(1.0, uAspect * 0.62));
          c *= 1.0 - uVig * v;
          c += (hash(vUv * 1000.0 + fract(uTime) * 7.0) - 0.5) * 0.018;
          gl_FragColor = vec4(clamp(c, 0.0, 1.0), t.a);
        }`,
    });
    this.composer.addPass(this.grade);

    this.hud = new Hud({
      onPlayAll: () => this.act(() => this.myTurn() && playAll(this.g!) > 0),
      onEnd: () => this.act(() => this.myTurn() && endTurn(this.g!)),
      onRecover: () => this.askRecover(),
      onEvilAlert: () => { if (this.g) this.inspectTarget({ kind: 'scheme' }); },
      onPrompt: (uid) => this.act(() => this.myPrompt() && resolvePrompt(this.g!, uid)),
      onChoice: (id) => this.act(() => this.myPrompt() && resolveChoice(this.g!, id)),
      onSpecial: (id) => this.act(() => this.myTurn() && doSpecial(this.g!, id)),
      onStart: (epic, setup, rulebook, table) => { this.lastSetup = setup; this.rulebook = rulebook; this.table = table; this.startRun(epic); },
      onFastForward: (on) => { this.fast = on; },
      onRestart: () => this.startRun(this.hard),
      onQuit: () => this.toTitle(),
      onPause: (p) => { this.paused = p; },
      onSound: (muted) => this.audio.setMuted(muted),
      onVolumes: (m, s) => this.audio.setVolumes(m, s),
      onMotion: (r) => { this.reducedMotion = r; },
      onInspectAction: (t) => { if (t) this.activate(t as Target); },
      uiSound: () => { this.audio.unlock(); this.audio.ui(); },
      onDeckList: (which) => this.showPile(which),
    });

    this.staticViews = {
      mastermind: this.makeStatic(-1, mastermindDef('rime', false)),
      scheme: this.makeStatic(-2, schemeDef('s_water')),
      support: this.makeStatic(-3, SUPPORT),
      sidekick: this.makeStatic(-4, SIDEKICK),
    };
    this.stacks = { villainDeck: this.makeStack('#ff5c7a', 'Villains'), heroDeck: this.makeStack('#5ce6ff', 'Heroes') };
    for (let i = 0; i < 5; i += 1) {
      const p = createPad('#ff3d5a', CITY_NAMES[i], i === 0 ? 'entry' : i === 4 ? 'escape' : '');
      this.cityPads.push(p);
      this.scene.add(p.mesh);
      const h = createPad('#ffc23d', 'HQ');
      this.hqPads.push(h);
      this.scene.add(h.mesh);
    }
    for (const [label, color] of [['Escaped', '#ff3d3d'], ['Scheme', '#b46bff'], ['Mastermind', '#ff3d6d'], ['Support', '#ffc23d'], ['Sidekick', '#7affd2'], ['Villain Deck', '#ff2d55'], ['Hero Deck', '#2fe0ff']] as const) {
      const p = createPad(color, label);
      this.miscPads.push(p);
      this.scene.add(p.mesh);
    }

    this.loop = new Loop((dt) => this.update(dt), () => this.render());
    this.bindInput();
    this.installTestHooks();
    this.applyLayout(true);
    const q = new URLSearchParams(window.location.search).get('q');
    if (q !== null) { this.forcedQuality = true; this.setQuality(Number(q)); }
    else if (this.quality === 'low') this.setQuality(1);
  }

  async boot(): Promise<void> {
    // Fonts are small and shape every label; the painted art streams in afterwards.
    await loadFonts();
    void loadCardArt();
    refreshLabels();
    refreshCardTextures();
    // Pre-warm textures for static cards so first frames don't hitch.
    for (const d of [this.staticViews.mastermind.def, this.staticViews.scheme.def, SUPPORT, SIDEKICK, STRIKE, TWIST]) cardTexture(d);
    for (const v of Object.values(this.staticViews)) v.setDef(v.def);
    this.forceTextureRefresh();
    this.loop.start();
    this.toTitle();
    this.hud.hideLoading();
  }

  private forceTextureRefresh(): void {
    // Card canvases drawn before fonts loaded must be regenerated; texture cache is created after loadFonts, so nothing to do.
  }

  start(): void {
    void this.boot();
  }

  dispose(): void {
    this.loop.stop();
    this.audio.dispose();
    this.renderer.dispose();
    window.__THREE_GAME_DIAGNOSTICS__ = undefined;
    window.__THREE_GAME_TEST_HOOKS__ = undefined;
  }

  // ---------------------------------------------------------------- setup helpers

  private makeStatic(uid: number, def: CardDef): CardView {
    const v = new CardView(uid, def, 'world');
    this.scene.add(v.group);
    return v;
  }

  private makeStack(color: string, label: string): { mesh: THREE.Mesh; label: THREE.Mesh; badge: ReturnType<typeof countBadge>; count: number } {
    const side = new THREE.MeshStandardMaterial({ color: '#d8dde8', roughness: 0.8 });
    const top = new THREE.MeshStandardMaterial({ map: backTexture(), emissiveMap: backTexture(), emissive: new THREE.Color(0.45, 0.45, 0.45), roughness: 0.4, metalness: 0.2 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(CARD_W * 0.98, 1, CARD_H * 0.98), [side, side, top, side, side, side]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // A comic count sticker on the lower part of the pile's top card, clear of the emblem.
    const badge = countBadge(label, color);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W * 0.92, CARD_W * 0.92 * 160 / 384), new THREE.MeshBasicMaterial({ map: badge.texture, transparent: true, depthWrite: false, toneMapped: false }));
    plane.rotation.x = -Math.PI / 2;
    plane.renderOrder = 5;
    mesh.add(plane);
    this.scene.add(mesh);
    return { mesh, label: plane, badge, count: -1 };
  }

  private setStack(key: 'villainDeck' | 'heroDeck', count: number, slot: Slot): void {
    const st = this.stacks[key];
    // Pile height grows with the count but levels off (the sticker shows the exact number), so a full
    // Hero Deck never hides the Villain Deck's floor label behind it.
    const h = Math.max(0.01, 0.3 * (1 - Math.exp(-count / 30)));
    st.mesh.scale.set(slot.s, h, slot.s);
    st.mesh.position.set(slot.x, h / 2, slot.z);
    st.mesh.visible = count > 0 && this.screen !== 'title';
    if (st.count !== count) {
      st.count = count;
      st.badge.set(count);
    }
    st.label.position.set(0, 0.5 + 0.02 / h, CARD_H * 0.27);
    // the sticker lies flat in the pile's xz plane, so the pile's height scale never distorts it
    st.label.scale.set(1, 1, 1);
  }

  // ---------------------------------------------------------------- layout / camera

  private computeMetrics(): Metrics {
    const W = Math.max(1, this.canvas.clientWidth);
    const H = Math.max(1, this.canvas.clientHeight);
    const portrait = H > W * 1.05;
    const safeB = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-b-px') || '0') || 0;
    const cw = portrait ? Math.min(W / 3.9, 118, H * 0.13) : Math.max(84, Math.min(H * 0.2, 150, W * 0.105));
    const ch = cw * 1.4;
    const handY = ch / 2 + 8 + safeB;
    const handTop = ch + 14 + safeB;
    const barH = 52;
    const barBottom = handTop;
    const playedScale = portrait ? 0.46 : 0.62;
    const playedY = portrait ? handTop + barH + 6 + (ch * playedScale) / 2 : handY + ch * 0.08;
    const boardBottom = portrait ? playedY + (ch * playedScale) / 2 + 14 : handTop + barH + 4;
    const boardTop = portrait ? 58 : 64;
    return { W, H, cw, ch, handY, handTop, barBottom, barH, playedY, playedScale, portrait, boardTop, boardBottom };
  }

  private applyLayout(force = false): void {
    const W = this.canvas.clientWidth;
    const H = this.canvas.clientHeight;
    if (!force && W === this.lastW && H === this.lastH) return;
    this.lastW = W;
    this.lastH = H;
    const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(W, H, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(W, H);
    this.bloom.resolution.set(W * dpr * 0.5, H * dpr * 0.5);
    this.grade.uniforms.uAspect.value = W / Math.max(1, H);
    this.m = this.computeMetrics();
    this.layout = this.m.portrait ? portraitLayout() : landscapeLayout();
    this.ortho.left = 0;
    this.ortho.right = W;
    this.ortho.top = H;
    this.ortho.bottom = 0;
    this.ortho.updateProjectionMatrix();
    this.fitCamera();
    this.fx.setPixelScale(H * dpr);
    this.hud.setMetrics(this.m.handTop, this.m.barH, this.m.portrait);
    this.placeStatics();
  }

  private fitCamera(): void {
    const L = this.layout;
    const mx = L.portrait ? 0 : 0.42;
    const mz = L.portrait ? 0 : 0.12;
    const b = { minX: L.bounds.minX - mx, maxX: L.bounds.maxX + mx, minZ: L.bounds.minZ - mz, maxZ: L.bounds.maxZ + mz };
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    const elev = THREE.MathUtils.degToRad(L.elevation);
    const dir = new THREE.Vector3(0, Math.sin(elev), Math.cos(elev));
    const cam = this.camera;
    cam.aspect = this.m.W / this.m.H;
    const yTop = 1 - (2 * this.m.boardTop) / this.m.H;
    const yBot = -1 + (2 * this.m.boardBottom) / this.m.H;
    const availH = yTop - yBot;
    const availW = 1.9;
    const corners = [
      new THREE.Vector3(b.minX, 0, b.minZ), new THREE.Vector3(b.maxX, 0, b.minZ),
      new THREE.Vector3(b.minX, 0, b.maxZ), new THREE.Vector3(b.maxX, 0, b.maxZ),
      new THREE.Vector3(b.minX, 0.3, b.minZ), new THREE.Vector3(b.maxX, 0.3, b.minZ),
    ];
    const target = new THREE.Vector3(cx, 0, cz);
    let lo = 3;
    let hi = 80;
    let span = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
    const measure = (d: number) => {
      cam.position.copy(target).addScaledVector(dir, d);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      const s = { minX: 9, maxX: -9, minY: 9, maxY: -9 };
      for (const c of corners) {
        const p = c.clone().project(cam);
        s.minX = Math.min(s.minX, p.x); s.maxX = Math.max(s.maxX, p.x);
        s.minY = Math.min(s.minY, p.y); s.maxY = Math.max(s.maxY, p.y);
      }
      return s;
    };
    for (let i = 0; i < 30; i += 1) {
      const mid = (lo + hi) / 2;
      const s = measure(mid);
      if (s.maxX - s.minX > availW || s.maxY - s.minY > availH) lo = mid;
      else hi = mid;
    }
    span = measure(hi);
    this.camBase.copy(cam.position);
    this.camLook.copy(target);
    // lens shift so the board centres in the free band between HUD and hand
    const shiftY = (yTop + yBot) / 2 - (span.minY + span.maxY) / 2;
    const shiftX = -(span.minX + span.maxX) / 2;
    cam.userData.shift = { x: shiftX, y: shiftY };
    this.applyLensShift();
  }

  private applyLensShift(): void {
    const cam = this.camera;
    cam.updateProjectionMatrix();
    const s = cam.userData.shift as { x: number; y: number } | undefined;
    if (s) {
      cam.projectionMatrix.elements[8] -= s.x;
      cam.projectionMatrix.elements[9] -= s.y;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }
  }

  private slotPlacement(s: Slot, y = 0.02, faceDown = false): Placement {
    return { pos: new THREE.Vector3(s.x, y, s.z), quat: faceDown ? FLAT_DOWN : FLAT, scale: s.s };
  }

  private placeStatics(): void {
    const L = this.layout;
    this.staticViews.mastermind.snap(this.slotPlacement(L.mastermind, 0.03));
    this.staticViews.scheme.snap(this.slotPlacement(L.scheme));
    this.staticViews.support.snap(this.slotPlacement(L.support));
    this.staticViews.sidekick.snap(this.slotPlacement(L.sidekick));
    this.env.placeHolo(L.mastermind.x, L.mastermind.z, L.mastermind.s);
    L.city.forEach((s, i) => this.cityPads[i].mesh.position.set(s.x, 0.005, s.z));
    this.env.cityStrip.position.set(0, 0.003, L.city[0].z);
    this.env.setDioramaVisible(!L.portrait);
    this.env.placeDiorama(L.city.map((c) => c.x), L.city[0].z - 1.32 * L.city[0].s - 0.15, L.city[0].s);
    this.env.hqStrip.position.set(0, 0.003, L.hq[0].z);
    const matW = this.env.placeMat(L.bounds, L.portrait ? 0.7 : 0.36, L.portrait ? 0.3 : 0.4);
    // keep the row bands inside the mat
    const bandX = (L.bounds.minX + L.bounds.maxX) / 2;
    for (const strip of [this.env.cityStrip, this.env.hqStrip]) { strip.scale.x = (matW - 0.5) / 7.4; strip.position.x = bandX; }
    L.hq.forEach((s, i) => this.hqPads[i].mesh.position.set(s.x, 0.005, s.z));
    const misc = [L.escape, L.scheme, L.mastermind, L.support, L.sidekick, L.villainDeck, L.heroDeck];
    misc.forEach((s, i) => {
      this.miscPads[i].mesh.position.set(s.x, 0.005, s.z);
      this.miscPads[i].mesh.scale.setScalar(s.s);
    });
    // Landscape: the Hero Deck pile sits right in front of the Villain Deck, so its "VILLAIN DECK" floor label
    // is tucked up against its own pad (and a touch smaller) to stay clear of the pile in front.
    const vdLabel = this.miscPads[5].label;
    vdLabel.position.set(0, L.portrait ? -0.98 : -0.86, 0.001);
    vdLabel.scale.setScalar(L.portrait ? 1 : 0.82);
    // Same for the city row: the HQ cards (and their ICE / power badges) sit just in front of it.
    for (const p of this.cityPads) {
      p.label.position.set(0, L.portrait ? -0.98 : -0.86, 0.001);
      p.label.scale.setScalar(L.portrait ? 1 : 0.82);
    }
    if (this.g) this.reconcile(true);
  }

  private handSpacing(n: number): number {
    const m = this.m;
    const reserve = m.portrait ? 12 : Math.min(330, m.W * 0.25);
    const avail = Math.max(m.cw * 2, m.W - reserve * 2);
    return n > 1 ? Math.min(m.cw * 0.96, (avail - m.cw) / (n - 1)) : 0;
  }

  private handPlacement(i: number, n: number, lift = 0): Placement {
    const m = this.m;
    const spacing = this.handSpacing(n);
    const total = spacing * (n - 1);
    const x = m.W / 2 - total / 2 + spacing * i;
    const t = n > 1 ? i / (n - 1) - 0.5 : 0;
    const y = m.handY - Math.abs(t) * t * 0 - t * t * m.ch * 0.12 + lift;
    const rot = -t * (n > 4 ? 0.12 : 0.06);
    return { pos: new THREE.Vector3(x, y, 10 + i), quat: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rot), scale: m.cw };
  }

  private playedPlacement(i: number, n: number): Placement {
    const m = this.m;
    const w = m.cw * m.playedScale;
    const maxW = m.portrait ? m.W - 24 - 96 : Math.min(330, m.W * 0.25) - 24;
    const spacing = n > 1 ? Math.min(w * 0.72, (maxW - w) / (n - 1)) : 0;
    const x = (m.portrait ? 12 : 14) + w / 2 + spacing * i;
    return { pos: new THREE.Vector3(x, m.playedY, 1 + i), quat: IDENT, scale: w };
  }

  private screenToWorld(px: number, py: number, y = 0.5): THREE.Vector3 {
    const ndc = new THREE.Vector3((px / this.m.W) * 2 - 1, (py / this.m.H) * 2 - 1, 0.5);
    ndc.unproject(this.camera);
    const dir = ndc.sub(this.camera.position).normalize();
    const t = (y - this.camera.position.y) / dir.y;
    return this.camera.position.clone().addScaledVector(dir, t);
  }

  // ---------------------------------------------------------------- run lifecycle

  private startRun(hard: boolean): void {
    this.audio.unlock();
    this.audio.startMusic();
    this.hard = hard;
    this.seed = (this.seed * 7919 + 17) % 1000003;
    this.clearViews();
    const rivals = this.table.rivals ? RIVALS[this.table.rivals] : [];
    this.g = newGame({ hard, seed: this.seed, difficulty: this.rulebook ? 'rulebook' : 'normal', setup: this.lastSetup ? { ...this.lastSetup, epic: hard } : { epic: hard },
      players: rivals.length ? [{ name: 'You', ai: false }, ...rivals] : undefined, finalBlow: this.table.finalBlow });
    drainEvents(this.g);
    this.fast = false;
    this.aiAt = this.time + 2.4;
    this.staticViews.mastermind.setDef(this.g.mastermind);
    this.staticViews.scheme.setDef(this.g.schemeDef);
    this.mmKey = '';
    this.screen = 'play';
    this.paused = false;
    this.seqUntil = this.time + 0.4;
    this.hud.showPlay(this.g);
    // Snap straight to the play camera (don't wait for an unpaused frame).
    this.fitCamera();
    this.camDirty = false;
    this.camera.position.copy(this.camBase);
    this.camera.lookAt(this.camLook);
    this.applyLensShift();
    this.reconcile(true);
    // replay the opening reveal for drama
    this.banner(this.g.schemeDef.name, this.g.mastermind.name.toUpperCase(), '#2fe0ff', 1.8);
    if (rivals.length) {
      const first = this.g.players[this.g.cur];
      this.at(2.0, () => this.banner(`Versus ${rivals.map((r) => r.name).join(' & ')} · most VP wins`, first.id === 0 ? 'YOU GO FIRST' : `${first.name.toUpperCase()} GOES FIRST`, '#ffc23d', 1.6));
    }
    this.hud.update(this.g);
  }

  /** The human's own piles (seat 0). */
  private get me(): PlayerState { return this.g!.players[0]; }

  /** True when the human may act: their turn, nothing pending for anyone. */
  private myTurn(): boolean {
    const g = this.g;
    return !!g && g.cur === 0 && !g.pending;
  }

  /** True when the open prompt is the human's to answer. */
  private myPrompt(): boolean {
    const p = this.g?.pending;
    return !!p && (p.player ?? 0) === 0;
  }

  /** Let the AI take one step when it's a rival's turn or a rival must answer a prompt. */
  /** Recover gives up the rest of the turn's recruiting and fighting, so ask first. */
  private askRecover(): void {
    const g = this.g;
    if (!g || this.screen !== 'play' || this.paused || !this.myTurn() || !canRecover(g)) return;
    const n = g.hand.filter((c) => c.def.kind === 'wound').length;
    const lose = [g.atk > 0 ? `<b>${g.atk} Attack</b>` : '', g.rec > 0 ? `<b>${g.rec} Recruit</b>` : ''].filter(Boolean).join(' and ');
    this.hud.confirm('Recover?',
      `KO ${n === 1 ? 'the <b>Wound</b>' : `all <b>${n} Wounds</b>`} in your hand.<br>You <b>can't recruit or fight</b> for the rest of this turn (Fight Crime included)${lose ? ` — the ${lose} you have now will go unused` : ''}. You can still play cards.`,
      'Recover', () => this.act(() => this.myTurn() && recover(g)));
  }

  private driveAI(): void {
    const g = this.g;
    if (!g || this.screen !== 'play' || this.paused || g.phase !== 'main' || this.hud.modalOpen() && !this.hud.promptOpen()) return;
    const aiPrompt = !!g.pending && (g.pending.player ?? 0) !== 0;
    if (!aiPrompt && (g.pending || g.cur === 0)) return;
    // Wait for the previous move's animation to finish so the player can follow what the rival did.
    if (this.time < this.aiAt || this.time < this.seqUntil + (this.fast ? -2.5 : 0.35)) return;
    // Rivals lay their cards down one at a time (the same order Play All would use), then fight/recruit step by step.
    const oneCard = !aiPrompt && g.hand.some((c) => canPlayCard(g, c));
    this.act(() => (oneCard && playAll(g, 1) > 0) || botStep(g) || true);
    this.aiAt = this.time + (this.fast ? 0.08 : aiPrompt ? 1.1 : oneCard ? 0.75 : 1.5);
  }

  private toTitle(): void {
    this.screen = 'title';
    this.g = null;
    this.clearViews();
    this.stacks.villainDeck.mesh.visible = false;
    this.stacks.heroDeck.mesh.visible = false;
    this.hud.showTitle();
  }

  private clearViews(): void {
    this.cityIdx.clear();
    this.comic?.clear();
    for (const v of this.views.values()) v.dispose();
    this.views.clear();
    for (const b of this.badgeSprites.values()) b.sprite.removeFromParent();
    this.badgeSprites.clear();
    this.scheduled.length = 0;
    this.fates.clear();
    this.revealUids.clear();
  }

  /** Run a rules action, then animate its consequences. */
  private act(fn: () => boolean | null | undefined | 0): void {
    if (!this.g || this.paused || this.screen !== 'play') return;
    this.audio.unlock();
    const before = this.g.turn;
    const ok = fn();
    if (!ok) {
      this.audio.denied();
      return;
    }
    this.processEvents(drainEvents(this.g), before !== this.g.turn);
    this.reconcile();
    this.hud.update(this.g);
  }

  private at(delay: number, fn: () => void): void {
    this.scheduled.push({ at: this.time + delay, fn });
  }

  private banner(kicker: string, title: string, color: string, dur = 1.3): void {
    this.hud.banner(kicker, title, color, dur);
  }

  private worldOf(uid: number): THREE.Vector3 | null {
    const v = this.views.get(uid);
    return v && v.layer === 'world' ? v.group.position.clone() : null;
  }

  private processEvents(events: GameEvent[], newTurn: boolean): void {
    const g = this.g!;
    const L = this.layout;
    // Never let the visual sequence fall more than a few seconds behind the rules (rapid input / bots).
    let seq = Math.min(2.5, Math.max(0, this.seqUntil - this.time));
    if (newTurn) seq += 0.35;
    const nameOf = (who: number | undefined) => g.players[who ?? 0]?.name ?? 'A player';
    for (const e of events) {
      const mine = (e.who ?? 0) === 0;
      switch (e.type) {
        case 'seat':
          if (e.player !== 0 && !this.fast) this.aiAt = Math.max(this.aiAt, this.time + seq + 1.6);
          this.at(seq, () => {
            this.audio.turn();
            this.banner(e.player === 0 ? 'Your move' : `${g.players[e.player].name}'s move`, e.player === 0 ? 'YOUR TURN' : `${g.players[e.player].name.toUpperCase()}'S TURN`, e.player === 0 ? '#2fe0ff' : '#ffc23d', 1.1);
          });
          seq += 0.9;
          break;
        case 'tie':
          this.at(Math.min(seq, 2.5) + 1.2, () => { this.audio.win(); this.finish('tie'); });
          break;
        case 'turn':
          this.at(seq, () => { this.audio.turn(); this.hud.turnPulse(e.turn); });
          break;
        case 'reveal': {
          this.revealUids.add(e.uid);
          const def = e.kind === 'strike' ? STRIKE : e.kind === 'twist' ? TWIST : null;
          const s = seq;
          this.at(s, () => this.audio.reveal());
          if (def) this.temporaryReveal(e.uid, def, s);
          else this.pendingRevealDelay.set(e.uid, s);
          seq += 1.1;
          break;
        }
        case 'enter':
          this.at(Math.max(0, seq - 0.35), () => this.audio.enter());
          break;
        case 'escape': {
          this.fates.set(e.uid, 'escape');
          this.at(seq, () => {
            this.audio.escape();
            this.fx.flash('rgba(255,30,40,0.6)', this.reducedMotion ? 0.15 : 0.45);
            const p = new THREE.Vector3(L.escape.x, 0.2, L.escape.z);
            this.fx.ring(p, '#ff2d2d', 2, 0.7);
            this.fx.emit(p, { count: 60, color: '#ff3d3d', speed: 5, size: 0.12, life: 0.8 });
            this.fx.addShake(0.3);
            this.banner('City breached', 'VILLAIN ESCAPED', '#ff3d4d');
          });
          seq += 0.9;
          break;
        }
        case 'capture':
          this.at(seq, () => {
            this.audio.capture();
            const p = e.by ? this.worldOf(e.by) : new THREE.Vector3(L.mastermind.x, 0.3, L.mastermind.z);
            if (p) this.fx.emit(p.setY(0.4), { count: 30, color: '#fff2c4', speed: 1.5, size: 0.1, life: 0.8, up: 1 });
            this.toast(e.by ? 'A Bystander was taken hostage.' : `${g.mastermind.name} takes a hostage.`);
          });
          seq += 0.4;
          break;
        case 'strike':
          this.at(seq + 0.55, () => {
            this.audio.strike();
            const from = new THREE.Vector3(L.mastermind.x, 0.4, L.mastermind.z);
            if (e.safe) {
              this.audio.shield();
              this.fx.shieldBlock(from, this.screenToWorld(this.m.W / 2, this.m.handY, 1.5));
            } else if (!this.reducedMotion) for (let i = 0; i < 3; i += 1) this.fx.bolt(from, this.screenToWorld(this.m.W / 2 + (i - 1) * 120, this.m.handY, 1.5), '#ff3d3d', 0.5);
            this.fx.flash('rgba(255,20,30,0.7)', this.reducedMotion ? 0.15 : 0.6);
            this.fx.addShake(e.safe ? 0.3 : 0.7);
            this.banner(`${g.mastermind.name} strikes`, e.safe ? 'MASTER STRIKE — BLOCKED' : 'MASTER STRIKE', '#ff3d4d', 1.6);
          });
          seq += 0.6;
          break;
        case 'twist':
          this.at(seq + 0.55, () => {
            this.audio.twist();
            const c = new THREE.Vector3(0, 0.1, L.city[2].z);
            this.fx.ring(c, '#b46bff', 7, 1.1);
            this.fx.ring(new THREE.Vector3(L.scheme.x, 0.1, L.scheme.z), '#b46bff', 2.2, 0.8);
            for (const s of L.city) this.fx.emit(new THREE.Vector3(s.x, 0.3, s.z), { count: 25, color: '#c48aff', speed: 2, size: 0.1, life: 0.9, up: 2, gravity: 1 });
            this.fx.flash('rgba(140,60,255,0.6)', this.reducedMotion ? 0.12 : 0.45);
            this.fx.addShake(0.4);
            this.banner(`Scheme Twist ${e.n} / ${g.maxTwists}`, g.schemeDef.name.toUpperCase(), '#b46bff', 1.8);
          });
          seq += 0.6;
          break;
        case 'wound':
          if (mine) this.at(seq, () => { this.audio.wound(); this.fx.flash('rgba(255,0,0,0.8)', this.reducedMotion ? 0.15 : 0.5); this.toast('You gained a Wound.'); });
          else this.at(seq, () => { this.audio.capture(); this.toast(`${nameOf(e.who)} gains a Wound.`); });
          seq += 0.3;
          break;
        case 'play':
          this.at(0, () => this.audio.play(e.power));
          if (e.power) {
            const card = g.players[g.cur].played.find((c) => c.uid === e.uid);
            const fac = card && card.def.kind === 'hero' ? card.def.faction : 'basic';
            this.at(0.15, () => this.hud.powerPing());
            this.at(0.32, () => {
              this.audio.power(fac);
              const v = this.views.get(e.uid);
              if (v && v.layer === 'overlay') this.comic.power(v.group.position.x, this.m.H - v.group.position.y - this.m.ch * 0.25, FACTION_INFO[fac].color, FACTION_INFO[fac].glyph);
            });
          }
          break;
        case 'defeat':
          this.fates.set(e.uid, 'defeat');
          this.at(0, () => {
            this.audio.hit();
            this.at(0.08, () => this.audio.shatter());
            const slot = e.cityIndex >= 0 ? L.city[e.cityIndex] : L.mastermind;
            const p = this.worldOf(e.uid) ?? new THREE.Vector3(slot.x, 0.1, slot.z);
            this.fx.defeatBurst(p, '#ff7a2d');
            if (!this.reducedMotion) this.fx.flash('rgba(255,140,40,0.35)', 0.25);
          });
          break;
        case 'rescue':
          this.at(seq * 0.2, () => { this.audio.rescue(); if (mine) this.hud.vpPulse(); });
          break;
        case 'recruit':
          this.fates.set(e.uid, 'recruit');
          this.at(0, () => {
            this.audio.recruit();
            const slot = e.from === 'hq' ? L.hq[e.hqIndex] : e.from === 'support' ? L.support : L.sidekick;
            const color = e.from === 'hq' ? FACTION_INFO[(this.viewDefFaction(e.uid))].color : '#ffc23d';
            this.fx.recruitBurst(new THREE.Vector3(slot.x, 0.1, slot.z), color);
            if (mine) this.hud.discardPulse();
          });
          break;
        case 'hqKO':
          this.fates.set(e.uid, 'hqKO');
          break;
        case 'ko':
          this.fates.set(e.uid, 'ko');
          {
            const v = this.views.get(e.uid);
            const pos = v ? v.group.position.clone() : null;
            const layer = v?.layer;
            const card = g.ko.find((c) => c.uid === e.uid);
            const col = card && card.def.kind === 'hero' ? FACTION_INFO[card.def.faction].color : '#ff3d3d';
            this.at(0, () => {
              this.audio.ko();
              this.audio.koRip();
              if (pos && layer === 'overlay') this.comic.scraps(pos.x, this.m.H - pos.y, col);
              else if (pos) this.fx.shards(pos.setY(0.3), col, 16);
              else if (mine) { const d = this.hud.discardScreenPos(); this.comic.scraps(d.x + 40, d.y - 50, col); }
              else { const d = this.hud.seatScreenPos(e.who ?? 0); this.comic.scraps(d.x, d.y + 20, col); }
            });
          }
          break;
        case 'draw':
          if (mine) this.at(seq * 0.3, () => this.audio.draw());
          break;
        case 'shuffle':
          if (mine) this.at(seq * 0.3, () => { this.audio.shuffle(); this.toast('Discard pile shuffled into your deck.'); });
          break;
        case 'heal':
          this.at(0, () => { this.audio.heal(); this.toast(`${mine ? 'Recovered' : `${nameOf(e.who)} recovers`} ${e.count} Wound${e.count > 1 ? 's' : ''}.`); });
          break;
        case 'mastermind':
          this.at(0, () => {
            this.audio.mastermind();
            const p = new THREE.Vector3(L.mastermind.x, 0.3, L.mastermind.z);
            this.fx.defeatBurst(p, '#ff3d6d');
            this.fx.ring(p, '#ffcc4d', 4, 0.9);
            this.fx.emit(p, { count: 160, color: '#ffcc4d', speed: 8, size: 0.14, life: 1 });
            this.fx.addShake(0.8);
            this.fx.hitstop = 0.16;
            this.fx.flash('rgba(255,200,80,0.6)', this.reducedMotion ? 0.15 : 0.55);
            const tactic = g.players[e.who ?? 0].victory.find((c) => c.uid === e.tactic);
            const by = g.players.length > 1 ? ` by ${mine ? 'you' : nameOf(e.who)}` : '';
            this.banner(e.remaining > 0 ? `Tactic claimed${by} · ${e.remaining} left` : `Final tactic${by}`, tactic ? tactic.def.name.toUpperCase() : `${g.mastermind.name.toUpperCase()} REELS`, '#ffcc4d', 1.8);
            if (tactic && e.remaining > 0 && (mine || g.players.length > 1)) this.at(0.5, () => { if (!this.hud.promptOpen()) this.hud.inspect(this.inspectable(tactic.def), null, mine ? 'Tactic claimed' : `Tactic claimed by ${nameOf(e.who)}`); });
          });
          break;
        case 'endTurn':
          break;
        case 'hope':
          this.at(seq * 0.3, () => { this.hud.hopePulse(); if (e.value > 0) this.audio.rescue(); else this.audio.capture(); });
          break;
        case 'transform': {
          const owner = g.players[e.who ?? 0];
          const into = owner.hand.find((c) => c.uid === e.into) ?? owner.played.find((c) => c.uid === e.into);
          this.fates.set(e.uid, 'ko');
          this.at(0.2, () => { this.audio.mastermind(); this.fx.flash('rgba(255,230,120,0.4)', this.reducedMotion ? 0.1 : 0.3); this.toast(into ? `Transform! ${into.def.name} joins ${mine ? 'your' : `${owner.name}'s`} hand.` : 'Transform!'); });
          break;
        }
        case 'freeze':
          this.at(seq, () => {
            this.audio.freeze();
            e.slots.forEach((i, k) => this.fx.frost(new THREE.Vector3(L.hq[i].x, 0, L.hq[i].z), this.reducedMotion ? 0 : k * 0.07));
          });
          seq += 0.4;
          break;
        case 'thaw':
          this.at(0, () => { this.audio.thaw(); this.fx.thawBurst(new THREE.Vector3(L.hq[e.index].x, 0, L.hq[e.index].z)); });
          break;
        case 'note':
          this.at(seq * 0.5, () => this.toast(e.text));
          break;
        case 'won':
          this.at(1.6, () => { this.audio.win(); this.finish('won'); });
          break;
        case 'lost':
          this.at(Math.min(seq, 2.5) + 1.2, () => { this.audio.lose(); this.finish('lost'); });
          break;
        default:
          break;
      }
    }
    this.seqUntil = this.time + seq;
  }

  private pendingRevealDelay = new Map<number, number>();

  private viewDefFaction(uid: number): keyof typeof FACTION_INFO {
    const v = this.views.get(uid);
    return v && v.def.kind === 'hero' ? v.def.faction : 'basic';
  }

  private revealPose(): Placement {
    // floating in front of the camera, centred over the board
    const p = this.screenToWorld(this.m.W / 2, (this.m.H - this.m.boardTop + this.m.boardBottom) / 2, 2.6);
    const q = this.camera.quaternion.clone();
    return { pos: p, quat: q, scale: this.layout.portrait ? 1.9 : 1.75 };
  }

  private temporaryReveal(uid: number, def: CardDef, delay: number): void {
    const v = new CardView(uid, def, 'world');
    const vd = this.layout.villainDeck;
    v.snap(this.slotPlacement(vd, 0.3, true));
    v.group.visible = false;
    this.scene.add(v.group);
    this.views.set(uid, v);
    this.fates.set(uid, 'temp');
    this.at(delay, () => {
      v.group.visible = true;
      v.path([{ ...this.revealPose(), dur: 0.5, arc: 1, hold: 0.8, ease: 'out' }]);
      this.at(1.3, () => {
        v.dissolve(def.kind === 'twist' ? '#b46bff' : '#ff3d3d', 1.6);
        this.views.delete(uid);
        this.dying.push(v);
      });
    });
  }

  private dying: CardView[] = [];

  private finish(outcome: Outcome): void {
    if (!this.g || this.screen === 'end') return;
    this.screen = 'end';
    const g = this.g;
    const vp = totalVP(g, 0);
    const solo = g.players.length === 1;
    const won = outcome === 'won';
    const key = (g.settings.hard ? 'nv-best-hard' : 'nv-best') + (g.settings.difficulty === 'rulebook' ? '-rulebook' : '');
    const best = Math.max(vp, Number(localStorage.getItem(key) ?? 0));
    if (won && solo) localStorage.setItem(key, String(best));
    this.hud.showEnd(outcome, g, vp, won ? best : Number(localStorage.getItem(key) ?? 0));
    if (outcome !== 'lost') {
      const L = this.layout;
      for (let i = 0; i < 6; i += 1) this.at(i * 0.25, () => this.fx.emit(new THREE.Vector3(L.city[i % 5].x, 0.5, 0), { count: 80, color: ['#2fe0ff', '#ffc23d', '#b46bff', '#3dffa2', '#ff3d6d'][i % 5], speed: 7, size: 0.14, life: 1.4, up: 2 }));
    }
  }

  private toast(msg: string): void {
    this.hud.toast(msg);
  }

  // ---------------------------------------------------------------- reconciliation

  private ensureView(c: CardInst, layer: 'world' | 'overlay', spawn: () => Placement): CardView {
    let v = this.views.get(c.uid);
    if (v && v.layer !== layer) {
      // layer hop: retire old view
      v.fadeOut(6);
      this.dying.push(v);
      this.views.delete(c.uid);
      v = undefined;
    }
    if (!v) {
      v = new CardView(c.uid, c.def, layer);
      if (layer === 'overlay') {
        v.front.material = Object.assign(v.front.material as THREE.Material, { toneMapped: false });
        (v.back.material as THREE.Material).toneMapped = false;
        this.overlay.add(v.group);
      } else this.scene.add(v.group);
      v.snap(spawn());
      this.views.set(c.uid, v);
    }
    return v;
  }

  private reconcile(snap = false): void {
    const g = this.g;
    if (!g) return;
    const L = this.layout;
    const m = this.m;
    const seen = new Set<number>();
    const canAct = g.phase === 'main' && !g.pending && g.queue.length === 0 && g.cur === 0;
    const hand = this.me.hand;
    const played = g.players[g.cur].played;

    // city
    let slid = false;
    g.city.forEach((c, i) => {
      if (!c) return;
      seen.add(c.uid);
      const target = this.slotPlacement(L.city[i], 0.06);
      const isNew = !this.views.has(c.uid);
      const v = this.ensureView(c, 'world', () => this.slotPlacement(L.villainDeck, 0.3, true));
      if (isNew && this.revealUids.has(c.uid) && !snap) {
        const delay = this.pendingRevealDelay.get(c.uid) ?? 0;
        this.pendingRevealDelay.delete(c.uid);
        v.group.visible = delay <= 0.01;
        this.at(delay, () => {
          v.group.visible = true;
          v.path([
            { ...this.revealPose(), dur: 0.5, arc: 1, hold: 0.6, ease: 'out' },
            { ...target, dur: 0.45, arc: 0.6, ease: 'inOut' },
          ]);
          this.at(1.55, () => {
            const p = target.pos.clone();
            this.fx.ring(p.setY(0.05), '#ff2d55', 1.6, 0.5);
            this.fx.emit(p.setY(0.1), { count: 40, color: '#ff3d5a', speed: 3, size: 0.1, life: 0.6, spread: 0.3 });
            this.fx.addShake(0.2);
          });
        });
      } else if (snap) v.snap(target);
      else {
        v.goTo(target, 0.5, 0.25);
        const prev = this.cityIdx.get(c.uid);
        if (prev !== undefined && prev !== i) {
          if (!slid) { slid = true; this.audio.slide(); }
          const p = target.pos.clone();
          this.at(0.45, () => this.fx.dust(p));
        }
      }
      this.cityIdx.set(c.uid, i);
      v.glowTarget = canAct && canFightVillain(g, i) ? 1.5 : 0;
      v.glowUniforms.uColor.value.set('#ffd9a0');
      this.updateBadge(v, c.uid, this.villainChips(c, i));
    });

    // hq
    g.hq.forEach((c, i) => {
      if (!c) return;
      seen.add(c.uid);
      const target = this.slotPlacement(L.hq[i]);
      const isNew = !this.views.has(c.uid);
      const v = this.ensureView(c, 'world', () => this.slotPlacement(L.heroDeck, 0.3, true));
      if (snap) v.snap(target);
      else if (isNew) v.path([{ pos: target.pos.clone().setY(0.9), quat: FLAT, scale: 1, dur: 0.45, arc: 0.4, ease: 'out' }, { ...target, dur: 0.25 }]);
      else v.goTo(target);
      const frozen = g.frozen[i];
      v.glowTarget = canAct && (frozen ? fightBudget(g, false) >= unfreezeCost(g) : canRecruitHQ(g, i)) ? 1.4 : 0;
      v.glowUniforms.uColor.value.set(frozen ? '#9fe8ff' : '#fff3b0');
      v.setOpacity(frozen ? 0.5 : 1);
      this.updateBadge(v, c.uid, frozen ? [{ text: `ICE ${unfreezeCost(g)}`, color: '#dff8ff', bg: 'rgba(10,50,80,0.92)' }] : [], 0.44); // inside the card's top, clear of the city label above
    });

    // minions guarding the Mastermind (Hexed Swine, Corrupted Bodyguard) — the top one is fought first
    g.minions.forEach((c, i) => {
      seen.add(c.uid);
      const ms = L.mastermind;
      const slot = L.portrait ? { x: ms.x + 0.32 + i * 0.12, z: ms.z + 1.05, s: 0.62 } : { x: ms.x + 0.55 + i * 0.12, z: ms.z + 1.25, s: 0.62 };
      const target = this.slotPlacement(slot, 0.12 + i * 0.01);
      const v = this.ensureView(c, 'world', () => this.slotPlacement(L.hq[0], 0.3));
      if (snap) v.snap(target); else v.goTo(target, 0.5, 0.4);
      v.glowTarget = canAct && i === g.minions.length - 1 && canFightMinion(g) ? 1.3 : 0;
      v.glowUniforms.uColor.value.set('#ff9ad0');
      this.updateBadge(v, c.uid, [{ text: `${c.minion === 'bodyguard' ? 'GUARD' : 'SWINE'} ${villainStrength(g, c)}`, color: '#ffd0ea', bg: 'rgba(60,8,40,0.92)' }]);
    });

    // escape pile top
    const top = g.escaped[g.escaped.length - 1];
    if (top) {
      seen.add(top.uid);
      const v = this.ensureView(top, 'world', () => this.slotPlacement(L.escape));
      const tgt = this.slotPlacement(L.escape, 0.02 + g.escaped.length * 0.004);
      if (snap) v.snap(tgt); else v.goTo(tgt, 0.6, 0.8);
      v.glowTarget = 0;
      this.updateBadge(v, top.uid, []);
    }

    // hand — always the human's
    const n = hand.length;
    hand.forEach((c, i) => {
      seen.add(c.uid);
      const target = this.handPlacement(i, n);
      const isNew = !this.views.has(c.uid) || this.views.get(c.uid)!.layer !== 'overlay';
      const v = this.ensureView(c, 'overlay', () => ({ pos: new THREE.Vector3(36, 40, 10), quat: OVERLAY_BACK, scale: m.cw * 0.6 }));
      if (snap) v.snap(target);
      else if (isNew) {
        v.path([{ ...target, dur: 0.38, arc: 40, ease: 'out' }]);
        v.group.visible = false;
        const d = Math.max(0, this.seqUntil - this.time) * 0.25 + i * 0.06;
        this.at(d, () => { v.group.visible = true; v.path([{ ...this.handPlacement(i, n), dur: 0.38, arc: 40, ease: 'out' }]); });
      } else v.goTo(target, 0.28);
      v.group.renderOrder = 10 + i;
      const trig = g.cur === 0 ? powerTriggers(g, c) : powerTriggers(g, c).map((t) => ({ ...t, active: false }));
      const hot = trig.find((t) => t.active);
      v.glowTarget = canAct && c.def.kind === 'hero' ? (hot ? 1.4 : 0.7) : 0;
      v.glowUniforms.uColor.value.set(hot ? TOKEN_INFO[hot.key].color : c.def.kind === 'hero' ? FACTION_INFO[c.def.faction].color : '#ff2d2d');
      // Hand cards overlap: keep the chip inside this card's uncovered left strip, over the top of the art.
      const vis = i === n - 1 || n < 2 ? 1 : Math.min(1, this.handSpacing(n) / m.cw);
      const bw = Math.min(0.9, Math.max(0.42, vis - 0.06));
      this.updateBadge(v, c.uid, trig.map((t) => this.powerChip(t.key, t.active)), 0.3, { x: -0.5 + 0.03 + bw / 2, w: bw });
    });

    // played this turn — by whoever's turn it is (rivals' cards fly in from their scoreboard row)
    const pn = played.length;
    played.forEach((c, i) => {
      seen.add(c.uid);
      const v = this.ensureView(c, 'overlay', () => {
        if (g.cur === 0) return this.playedPlacement(i, pn);
        const sp = this.hud.seatScreenPos(g.cur);
        return { pos: new THREE.Vector3(sp.x, m.H - sp.y, 40), quat: IDENT, scale: m.cw * 0.3 };
      });
      const target = this.playedPlacement(i, pn);
      if (snap) v.snap(target); else v.goTo(target, 0.32, 30, 'out');
      v.glowTarget = 0;
      this.updateBadge(v, c.uid, []);
    });

    // retire unseen views with an exit animation
    for (const [uid, v] of this.views) {
      if (seen.has(uid) || this.fates.get(uid) === 'temp') continue;
      this.views.delete(uid);
      this.retire(v, this.fates.get(uid));
      this.fates.delete(uid);
      const b = this.badgeSprites.get(uid);
      if (b) { b.sprite.removeFromParent(); this.badgeSprites.delete(uid); }
    }

    // stacks + statics
    this.setStack('villainDeck', g.villainDeck.length, L.villainDeck);
    this.setStack('heroDeck', g.heroDeck.length, L.heroDeck);
    const sv = this.staticViews;
    sv.mastermind.glowTarget = canAct && canFightMastermind(g) ? 1.2 : 0;
    sv.mastermind.glowUniforms.uColor.value.set('#ffcc4d');
    sv.support.glowTarget = canAct && g.supportLeft > 0 && recruitBudget(g) >= SUPPORT.cost ? 0.8 : 0;
    sv.support.glowUniforms.uColor.value.set('#ffc23d');
    sv.sidekick.glowTarget = canAct && !g.sidekickUsed && g.sidekickLeft > 0 && recruitBudget(g) >= SIDEKICK.cost ? 0.8 : 0;
    sv.sidekick.glowUniforms.uColor.value.set('#7affd2');
    sv.sidekick.setOpacity(g.sidekickUsed ? 0.45 : 1);
    this.updateMastermindBadge();
    this.updateStrikeBadge();

    // danger: Bridge occupied and entry about to push
    const full = g.city.filter(Boolean).length;
    this.cityPads.forEach((p, i) => {
      p.uniforms.uAlert.value = (i === 4 && g.city[4] && full >= 4) || (g.schemeDef.id === 's_cyclone' && g.scheme.tornado === i && i > 0) ? 1 : 0;
      p.uniforms.uActive.value = g.city[i] ? 0.6 : 0;
    });
    this.hqPads.forEach((p) => { p.uniforms.uActive.value = 0.3; });
    this.env.setDistricts(g.city.map(Boolean));
    this.hud.setDanger(g.twists >= g.maxTwists - 1 || !!g.schemeDef.danger?.(g));
    // Spell out how close evil is to winning, and call it out each time it gets closer.
    const ew = evilWarning(g);
    this.hud.setEvilAlert(ew);
    const lvl = ew?.level ?? 0;
    if (lvl > this.evilLevel && this.screen === 'play') {
      const at = Math.max(0.2, this.seqUntil - this.time);
      this.at(at, () => {
        this.audio.alarm();
        this.banner(ew!.text, lvl === 2 ? 'EVIL WINS NEXT!' : 'EVIL WINS SOON', '#ff3d3d', 1.8);
      });
    }
    this.evilLevel = lvl;
    this.env.setTrimColor(g.twists >= g.maxTwists - 1 ? '#b46bff' : '#2fe0ff', 2.2);
  }

  /** Seat whose piles hold this card (−1 = nobody's). */
  private ownerOf(uid: number): number {
    const g = this.g;
    if (!g) return -1;
    for (const p of g.players) if ([p.deck, p.hand, p.discard, p.played, p.victory].some((pile) => pile.some((c) => c.uid === uid))) return p.id;
    return -1;
  }

  private retire(v: CardView, fate: string | undefined): void {
    this.dying.push(v);
    // Bound the number of in-flight exit animations so input spam can't snowball frame cost.
    while (this.dying.length > 24) this.dying.shift()!.dispose();
    const m = this.m;
    if (v.layer === 'overlay') {
      if (fate === 'ko') {
        v.path([{ pos: v.group.position.clone().add(new THREE.Vector3(0, m.ch * 0.6, 50)), quat: v.group.quaternion, scale: v.group.scale.x * 1.1, dur: 0.3, ease: 'out' }]);
        v.dissolve('#b46bff', 1.8);
      } else {
        // to the owner's discard pile: yours bottom-left, a rival's scoreboard row
        const owner = this.ownerOf(v.uid);
        const d = owner > 0 ? this.hud.seatScreenPos(owner) : this.hud.discardScreenPos();
        v.path([{ pos: new THREE.Vector3(d.x, m.H - d.y, 50), quat: IDENT, scale: m.cw * 0.25, dur: 0.42, arc: 60, ease: 'inOut' }]);
        this.at(0.3, () => v.fadeOut(6));
      }
      return;
    }
    switch (fate) {
      case 'defeat':
        v.path([{ pos: v.group.position.clone().setY(0.6), quat: v.group.quaternion, scale: v.group.scale.x * 1.08, dur: 0.12, ease: 'out' }]);
        this.at(0.06, () => v.dissolve('#ff8a2d', 1.5));
        break;
      case 'recruit': {
        const owner = this.ownerOf(v.uid);
        const d = owner > 0 ? this.hud.seatScreenPos(owner) : this.hud.discardScreenPos();
        const dest = this.screenToWorld(d.x, m.H - d.y, 2.5);
        v.path([
          { pos: v.group.position.clone().setY(1.0), quat: FLAT, scale: 1.15, dur: 0.25, ease: 'out' },
          { pos: dest, quat: this.camera.quaternion.clone(), scale: 0.3, dur: 0.45, arc: 1, ease: 'inOut' },
        ]);
        this.at(0.55, () => v.fadeOut(5));
        break;
      }
      case 'hqKO':
        this.at(Math.max(0, this.seqUntil - this.time) - 0.3, () => {
          v.dissolve('#ff7a1a', 1.2);
          this.audio.burn();
          this.fx.burn(v.group.position.clone().setY(0));
        });
        break;
      default:
        v.fadeOut(4);
    }
  }

  private badgeTex = new Map<string, THREE.CanvasTexture>();
  private villainChips(c: CardInst, idx: number): Chip[] {
    const g = this.g!;
    const out: Chip[] = [];
    if (c.def.kind === 'villain') {
      const d = villainStrength(g, c, idx) - c.def.strength;
      if (d) out.push({ text: `${d > 0 ? '+' : ''}${d}`, color: '#e8d0ff', bg: 'rgba(30,8,60,0.92)' });
      const sh = shieldsLeft(c);
      if (sh) out.push({ text: `⛨${sh}`, color: '#bff4ff', bg: 'rgba(8,40,60,0.92)' });
    }
    const by = c.captured.filter((x) => x.def.kind === 'bystander').length;
    const heroes = c.captured.length - by;
    if (by && !(c.def.kind === 'villain' && c.def.shield)) out.push({ text: `◉${by}`, color: '#fff2c4', bg: 'rgba(40,30,10,0.92)' });
    if (heroes) out.push({ text: `★${heroes}`, color: '#9ff0ff', bg: 'rgba(8,30,40,0.92)' });
    return out;
  }

  /** Team-trigger chip for a hand card: bright in the team colour once the trigger is met this turn, dim until then. */
  private powerChip(key: keyof typeof TOKEN_INFO, active: boolean): Chip {
    const info = TOKEN_INFO[key];
    const short: Record<string, string> = {
      aegis: 'AEGIS', ascendant: 'ASCEND', owls: 'OWLS', occult: 'OCCULT', patrol: 'PATROL',
      strength: 'STR', instinct: 'INST', covert: 'COVERT', tech: 'TECH', ranged: 'RANGED',
    };
    return active
      ? { text: `● ${short[key] ?? key.toUpperCase()}`, color: info.color, bg: info.dark }
      : { text: `○ ${short[key] ?? key.toUpperCase()}`, color: 'rgba(225,232,244,0.9)', bg: 'rgba(12,14,22,0.9)' };
  }

  /**
   * Chip badge on a card. Default: one row centred above the card. With `strip`, chips stack
   * vertically inside the card's visible left strip (hand cards overlap their right neighbour).
   */
  private updateBadge(v: CardView, uid: number, chips: Chip[], y = 0.62, strip?: { x: number; w: number }): void {
    const key = chips.map((c) => c.text).join('|');
    let b = this.badgeSprites.get(uid);
    if (!key) {
      if (b) b.sprite.visible = false;
      return;
    }
    if (!b) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false }));
      sprite.renderOrder = 50;
      v.group.add(sprite);
      sprite.position.set(0, 0.62, 0.35);
      sprite.scale.set(0.95, 0.33, 1);
      b = { sprite, key: '' };
      this.badgeSprites.set(uid, b);
    }
    const shown = chips.slice(0, 2);
    const stacked = !!strip;
    b.sprite.visible = true;
    if (strip) {
      b.sprite.position.set(strip.x, y, 0.35);
      b.sprite.scale.set(strip.w, (strip.w * 100 / 288) * shown.length, 1);
    } else {
      b.sprite.position.set(0, y, 0.35);
      b.sprite.scale.set(0.95, 0.33, 1);
    }
    const fullKey = `${stacked ? 'v' : 'h'}:${key}`;
    if (b.key !== fullKey) {
      b.key = fullKey;
      const tkey = `${stacked ? 'v' : 'h'}:` + chips.map((c) => `${c.text}/${c.color}`).join('|');
      let t = this.badgeTex.get(tkey);
      if (!t) {
        const cv = document.createElement('canvas');
        cv.width = 288;
        cv.height = stacked ? 100 * shown.length : 100;
        const x = cv.getContext('2d')!;
        x.font = '800 46px Oxanium, sans-serif';
        x.textBaseline = 'middle';
        x.textAlign = 'center';
        const w = stacked ? 272 : shown.length === 1 ? 200 : 136;
        let cx = stacked ? 8 : (288 - (shown.length * w + (shown.length - 1) * 8)) / 2;
        shown.forEach((c, i) => {
          const top = stacked ? 100 * i + 10 : 12;
          x.fillStyle = c.bg;
          x.strokeStyle = c.color;
          x.lineWidth = 4;
          x.beginPath(); x.roundRect(cx, top, w, stacked ? 80 : 76, 12); x.fill(); x.stroke();
          x.fillStyle = c.color;
          x.fillText(c.text, cx + w / 2, top + 40, w - 16);
          if (!stacked) cx += w + 8;
        });
        t = new THREE.CanvasTexture(cv);
        t.colorSpace = THREE.SRGBColorSpace;
        this.badgeTex.set(tkey, t);
      }
      (b.sprite.material as THREE.SpriteMaterial).map = t;
      b.sprite.material.needsUpdate = true;
    }
  }

  /** "STRIKES N" sticker on the Mastermind, only in games where a card counts face-up Master Strikes
   *  (Kessler Vane, Valkyr's Olive and Spear / Gauntlets, Blades for Hire's Inkskin / Ashfall). */
  private updateStrikeBadge(): void {
    const g = this.g;
    if (!g) return;
    const s = g.setup;
    const counts = s.mastermind.startsWith('vane') || s.heroes.includes('valkyr') || s.villains.includes('blades');
    const n = strikesFaceUp(g);
    this.updateBadge(this.staticViews.mastermind, -7001,
      counts ? [{ text: `⚡ STRIKES ${n}`, color: n ? '#fff3a0' : '#e8e8f0', bg: n ? 'rgba(150,20,40,0.94)' : 'rgba(30,24,40,0.88)' }] : [], 0.62);
  }

  private mmBadge: THREE.Sprite | null = null;
  private mmKey = '';
  private updateMastermindBadge(): void {
    const g = this.g;
    if (!g) return;
    const key = `${g.mastermindHostages.length}|${g.tactics.length}|${mastermindStrength(g)}`;
    if (key === this.mmKey) return;
    this.mmKey = key;
    if (!this.mmBadge) {
      this.mmBadge = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false }));
      this.mmBadge.renderOrder = 50;
      this.staticViews.mastermind.group.add(this.mmBadge);
      this.mmBadge.position.set(0, -0.86, 0.3);
      this.mmBadge.scale.set(1.0, 0.25, 1);
    }
    const cv = document.createElement('canvas');
    cv.width = 400;
    cv.height = 100;
    const x = cv.getContext('2d')!;
    x.fillStyle = 'rgba(12,4,10,0.9)';
    x.strokeStyle = '#ff3d6d';
    x.lineWidth = 4;
    x.beginPath(); x.roundRect(4, 8, 392, 84, 14); x.fill(); x.stroke();
    for (let i = 0; i < 4; i += 1) {
      x.save();
      x.translate(40 + i * 46, 50);
      x.rotate(Math.PI / 4);
      x.fillStyle = i < g.tactics.length ? '#ff3d6d' : 'rgba(255,255,255,0.12)';
      x.fillRect(-13, -13, 26, 26);
      x.restore();
    }
    x.font = '800 44px Oxanium, sans-serif';
    x.fillStyle = '#ffd27a';
    x.textBaseline = 'middle';
    x.fillStyle = '#ffb0b0';
    x.fillText(`⚔${mastermindStrength(g)}`, 222, 52);
    x.fillStyle = '#ffd27a';
    x.fillText(g.mastermindHostages.length ? `◉${g.mastermindHostages.length}` : '', 322, 52);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    const mat = this.mmBadge.material as THREE.SpriteMaterial;
    mat.map?.dispose();
    mat.map = t;
    mat.needsUpdate = true;
  }

  // ---------------------------------------------------------------- input

  private bindInput(): void {
    const c = this.canvas;
    c.addEventListener('pointermove', (e) => this.onMove(e));
    c.addEventListener('pointerdown', (e) => this.onDown(e));
    c.addEventListener('pointerup', (e) => this.onUp(e));
    c.addEventListener('pointercancel', () => this.cancelPress());
    c.addEventListener('pointerleave', () => { this.setHover(null, null); this.cancelPress(); });
    c.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const t = this.pick(e);
      if (t) this.inspectTarget(t);
    });
    window.addEventListener('blur', () => this.cancelPress());
    window.addEventListener('keydown', (e) => {
      if (this.screen !== 'play') return;
      if (e.code === 'Escape') { if (this.hud.confirmOpen()) this.hud.closeConfirm(); else this.hud.togglePause(); return; }
      if (this.paused || this.hud.modalOpen()) return;
      // Keyboard shortcuts act only on your own turn (never for an AI rival).
      if (e.code === 'Space') { e.preventDefault(); this.act(() => this.myTurn() && playAll(this.g!) > 0); }
      if (e.code === 'KeyE') this.act(() => this.myTurn() && endTurn(this.g!));
      if (e.code === 'KeyR') this.askRecover();
    });
    window.addEventListener('resize', () => this.applyLayout());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.cancelPress(); });
  }

  private cancelPress(): void {
    window.clearTimeout(this.pressTimer);
    this.pressTarget = null;
  }

  private pick(e: PointerEvent | MouseEvent): Target | null {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    this.pointer.set((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1);
    const g = this.g;
    if (!g) return null;
    // overlay first
    this.raycaster.setFromCamera(this.pointer, this.ortho);
    const ovHits = this.raycaster.intersectObjects(this.overlay.children, true).filter((h) => h.object.userData.cardView);
    ovHits.sort((a, b) => (b.object.parent?.parent?.position.z ?? 0) - (a.object.parent?.parent?.position.z ?? 0));
    for (const h of ovHits) {
      const v = h.object.userData.cardView as CardView;
      if (g.hand.some((c) => c.uid === v.uid)) return { kind: 'hand', uid: v.uid };
      if (g.played.some((c) => c.uid === v.uid)) return { kind: 'played', uid: v.uid };
    }
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const objs: THREE.Object3D[] = [...this.scene.children.filter((o) => o.type === 'Group'), this.stacks.villainDeck.mesh, this.stacks.heroDeck.mesh];
    const hits = this.raycaster.intersectObjects(objs, true);
    for (const h of hits) {
      if (h.object === this.stacks.villainDeck.mesh) return { kind: 'villainDeck' };
      if (h.object === this.stacks.heroDeck.mesh) return { kind: 'heroDeck' };
      const v = h.object.userData.cardView as CardView | undefined;
      if (!v) continue;
      const ci = g.city.findIndex((c) => c?.uid === v.uid);
      if (ci >= 0) return { kind: 'city', index: ci };
      const hi = g.hq.findIndex((c) => c?.uid === v.uid);
      if (hi >= 0) return { kind: 'hq', index: hi };
      if (v === this.staticViews.mastermind) return { kind: 'mastermind' };
      if (g.minions.some((c) => c.uid === v.uid)) return { kind: 'minion' };
      if (v === this.staticViews.scheme) return { kind: 'scheme' };
      if (v === this.staticViews.support) return { kind: 'support' };
      if (v === this.staticViews.sidekick) return { kind: 'sidekick' };
      if (g.escaped.some((c) => c.uid === v.uid)) return { kind: 'escape' };
    }
    return null;
  }

  private viewFor(t: Target | null): CardView | null {
    const g = this.g;
    if (!t || !g) return null;
    switch (t.kind) {
      case 'hand': case 'played': return this.views.get(t.uid) ?? null;
      case 'city': return g.city[t.index] ? this.views.get(g.city[t.index]!.uid) ?? null : null;
      case 'hq': return g.hq[t.index] ? this.views.get(g.hq[t.index]!.uid) ?? null : null;
      case 'mastermind': case 'scheme': case 'support': case 'sidekick': return this.staticViews[t.kind];
      case 'escape': { const e = g.escaped[g.escaped.length - 1]; return e ? this.views.get(e.uid) ?? null : null; }
      case 'minion': { const m = g.minions[g.minions.length - 1]; return m ? this.views.get(m.uid) ?? null : null; }
      default: return null;
    }
  }

  private setHover(v: CardView | null, t: Target | null): void {
    if (this.hovered && this.hovered !== v) this.hovered.hoverTarget = 0;
    if (v && v !== this.hovered) this.audio.hover();
    this.hovered = v;
    if (v) v.hoverTarget = 1;
    this.canvas.style.cursor = t ? 'pointer' : 'default';
    if (t && v && t.kind !== 'hand') this.hud.preview(v.def);
    else this.hud.preview(null);
  }

  private onMove(e: PointerEvent): void {
    if (this.screen !== 'play' || this.paused) return;
    if (this.pressTarget && Math.hypot(e.clientX - this.pressStart.x, e.clientY - this.pressStart.y) > 14) this.cancelPress();
    if (e.pointerType === 'touch') return;
    const t = this.pick(e);
    this.setHover(this.viewFor(t), t);
  }

  private onDown(e: PointerEvent): void {
    this.audio.unlock();
    if (this.screen !== 'play' || this.paused) return;
    const t = this.pick(e);
    this.pressTarget = t;
    this.longPressed = false;
    this.pressStart = { x: e.clientX, y: e.clientY };
    this.pressAt = performance.now();
    if (e.pointerType === 'touch') this.setHover(this.viewFor(t), t);
    window.clearTimeout(this.pressTimer);
    if (t) this.pressTimer = window.setTimeout(() => {
      this.longPressed = true;
      this.inspectTarget(t);
    }, 430);
  }

  private onUp(e: PointerEvent): void {
    window.clearTimeout(this.pressTimer);
    if (e.pointerType === 'touch') this.setHover(null, null);
    if (!this.pressTarget || this.longPressed || e.button === 2) { this.pressTarget = null; return; }
    const t = this.pressTarget;
    this.pressTarget = null;
    // Long press measured by time too, so a busy main thread can't turn it into a tap.
    if (performance.now() - this.pressAt >= 430) { this.inspectTarget(t); return; }
    this.activate(t);
  }

  private activate(t: Target): void {
    const g = this.g;
    if (!g || g.phase !== 'main') return;
    if (g.pending) { if (this.myPrompt()) this.hud.showPrompt(g.pending, (d) => this.inspectable(d), (uid) => this.zoneOf(uid)); return; }
    if (g.cur !== 0) { this.toast(`Wait — it's ${g.players[g.cur].name}'s turn.`); this.audio.denied(); return; }
    switch (t.kind) {
      case 'hand': {
        const c = g.hand.find((h) => h.uid === t.uid);
        if (c?.def.kind === 'wound') {
          this.toast(canRecover(g) ? 'Wounds do nothing. Recover KOs them all, but then you can\'t recruit or fight this turn.' : 'Wounds do nothing — Recover only works on a turn you haven\'t recruited or fought.');
          this.audio.denied();
          return;
        }
        this.act(() => playCard(g, t.uid));
        return;
      }
      case 'city': {
        const v = g.city[t.index];
        if (!v) return;
        if (!canFightVillain(g, t.index)) {
          const sh = shieldsLeft(v);
          const sd = v.def.kind === 'villain' ? v.def.shield : undefined;
          const atkWord = g.inverted ? 'Recruit (inverted)' : 'Attack';
          this.toast(sh && sd ? `Clear a ${sd.label} first: ${sd.atk} Attack${sd.rec ? ` + ${sd.rec} Recruit` : ''}.` : `${v.def.name} needs ${villainStrength(g, v, t.index)} ${atkWord} — you have ${fightBudget(g, t.index === 0 || t.index === 4)}.`);
          this.audio.denied(); this.nudge(t); return;
        }
        this.act(() => fightVillain(g, t.index));
        return;
      }
      case 'hq': {
        const h = g.hq[t.index];
        if (!h) return;
        if (g.frozen[t.index]) {
          if (fightBudget(g, false) < unfreezeCost(g)) { this.toast(`Frozen. Spend ${unfreezeCost(g)} Attack to thaw it.`); this.audio.denied(); this.nudge(t); return; }
          this.act(() => unfreeze(g, t.index));
          return;
        }
        if (!canRecruitHQ(g, t.index)) { this.toast(`${h.def.name} costs ${cardCost(h.def)} Recruit — you have ${recruitBudget(g)}.`); this.audio.denied(); this.nudge(t); return; }
        this.act(() => recruitHQ(g, t.index));
        return;
      }
      case 'mastermind':
        if (!canFightMastermind(g)) {
          const extra = g.mastermind.extraRecruit?.(g) ?? 0;
          this.toast(mastermindBlocked(g) || (g.tactics.length === 0 ? 'No tactics left.' : `${g.mastermind.name} needs ${mastermindStrength(g)} Attack${extra ? ` + ${extra} Recruit` : ''} — you have ${fightBudget(g, true)}.`));
          this.audio.denied();
          this.nudge(t);
          return;
        }
        this.act(() => fightMastermind(g));
        return;
      case 'minion': {
        const top = g.minions[g.minions.length - 1];
        if (!top) return;
        if (!canFightMinion(g)) { this.toast(`${top.def.name} (minion) needs ${villainStrength(g, top)} Attack.`); this.audio.denied(); this.nudge(t); return; }
        this.act(() => fightMinion(g));
        return;
      }
      case 'support':
        if (g.supportLeft <= 0) { this.toast('The Support stack is empty.'); this.audio.denied(); return; }
        if (recruitBudget(g) < SUPPORT.cost) { this.toast(`Grid Operators cost ${SUPPORT.cost} Recruit.`); this.audio.denied(); return; }
        this.act(() => recruitSupport(g));
        return;
      case 'sidekick':
        if (g.sidekickUsed) { this.toast('Only one Sidekick per turn.'); this.audio.denied(); return; }
        if (g.sidekickLeft <= 0) { this.toast('No Sidekicks left.'); this.audio.denied(); return; }
        if (recruitBudget(g) < SIDEKICK.cost) { this.toast(`Spark Rookies cost ${SIDEKICK.cost} Recruit.`); this.audio.denied(); return; }
        this.act(() => recruitSidekick(g));
        return;
      default:
        this.inspectTarget(t);
    }
  }

  private nudge(t: Target): void {
    const v = this.viewFor(t);
    if (!v) return;
    const base = v.group.position.clone();
    const side = v.layer === 'world' ? new THREE.Vector3(0.06, 0, 0) : new THREE.Vector3(6, 0, 0);
    v.path([
      { pos: base.clone().add(side), quat: v.group.quaternion, scale: v.group.scale.x, dur: 0.05 },
      { pos: base.clone().sub(side), quat: v.group.quaternion, scale: v.group.scale.x, dur: 0.08 },
      { pos: base, quat: v.group.quaternion, scale: v.group.scale.x, dur: 0.06 },
    ]);
  }

  private inspectable(def: CardDef): Inspectable {
    return { def };
  }

  private inspectTarget(t: Target): void {
    const g = this.g;
    if (!g) return;
    let def: CardDef | null = null;
    let action: string | null = null;
    let note = '';
    switch (t.kind) {
      case 'villainDeck':
        this.hud.info('Villain Deck', `${g.villainDeck.length} cards remain. Each turn begins with one: Villains (${g.setup.villains.length} group${g.setup.villains.length > 1 ? 's' : ''}), Henchmen, Bystanders, 5 Master Strikes and ${g.maxTwists} Scheme Twists. If it runs out, the game ends at the end of that turn.`);
        return;
      case 'heroDeck':
        this.hud.info('Hero Deck', `${g.heroDeck.length} Heroes left to arrive at HQ. This vigil: ${g.setup.heroes.map((h) => heroSet(h).name).join(', ')}. If it runs out, the game ends at the end of that turn.`);
        return;
      case 'escape':
        this.showPile('escaped');
        return;
      default: {
        const v = this.viewFor(t);
        if (!v) return;
        def = v.def;
      }
    }
    if (t.kind === 'hand' && def.kind === 'hero') action = 'Play';
    if (t.kind === 'city') {
      const c = g.city[t.index]!;
      const base = c.def.kind === 'villain' ? c.def.strength : 0;
      const sv = villainStrength(g, c, t.index);
      note = `Strength ${sv}${sv !== base ? ` (printed ${base})` : ''} · ${CITY_NAMES[t.index]}${c.captured.length ? ` · holding ${c.captured.length} card${c.captured.length > 1 ? 's' : ''}` : ''}${shieldsLeft(c) ? ` · ${shieldsLeft(c)} shield(s) to clear` : ''}`;
      action = canFightVillain(g, t.index) ? 'Fight' : null;
    }
    if (t.kind === 'hq') {
      if (g.frozen[t.index]) { note = `Frozen — spend ${unfreezeCost(g)} Attack to thaw.`; action = fightBudget(g, false) >= unfreezeCost(g) ? 'Thaw' : null; }
      else action = canRecruitHQ(g, t.index) ? 'Recruit' : null;
    }
    if (t.kind === 'minion') {
      const mi = g.minions[g.minions.length - 1];
      if (mi) { note = `Minion guarding ${g.mastermind.name} · Strength ${villainStrength(g, mi)}. Defeat it to gain or KO it.`; action = canFightMinion(g) ? 'Fight' : null; }
    }
    if (t.kind === 'mastermind') {
      const adj = g.settings.mods?.mmStrength ?? 0;
      const mmBonus = g.mastermind.bonus?.(g) ?? 0;
      note = `${mastermindBlocked(g) ? `${mastermindBlocked(g)} · ` : ''}Strength ${mastermindStrength(g)} = ${[`${g.mastermind.strength} printed`, ...(mmBonus ? [`${mmBonus > 0 ? '+' : '−'}${Math.abs(mmBonus)} from its ability`] : []), ...(adj ? [`${adj > 0 ? '+' : '−'}${Math.abs(adj)} Normal difficulty`] : [])].join(' ')} · ${g.tactics.length} tactic${g.tactics.length === 1 ? '' : 's'} left${g.mastermindHostages.length ? ` · ${g.mastermindHostages.length} hostage(s)` : ''}`;
      action = canFightMastermind(g) ? 'Fight' : null;
    }
    if (t.kind === 'scheme') note = `Twists: ${g.twists} / ${g.maxTwists}${g.schemeDef.status ? ` · ${g.schemeDef.status(g)}` : ''}`;
    if (t.kind === 'support' || t.kind === 'sidekick') action = 'Recruit';
    this.setHover(null, null);
    this.hud.inspect(this.inspectable(def), action ? { label: action, target: t } : null, note);
  }

  /** Where a prompt option lives, so choices drawn from several places say which one. */
  private zoneOf(uid: number): string | null {
    const g = this.g;
    if (!g) return null;
    const has = (pile: CardInst[]) => pile.some((c) => c.uid === uid);
    if (has(g.hand)) return 'Hand';
    if (has(g.discard)) return 'Discard';
    if (has(g.played)) return 'Played';
    if (has(g.deck)) return 'Deck';
    if (g.hq.some((c) => c?.uid === uid)) return 'HQ';
    if (g.city.some((c) => c?.uid === uid)) return 'City';
    if (has(g.victory)) return 'Victory';
    const rival = g.players.find((p) => p.id !== g.who && p.victory.some((c) => c.uid === uid));
    if (rival) return `${rival.name}'s Victory`;
    if (has(g.ko)) return 'KO pile';
    return null;
  }

  private showPile(which: 'deck' | 'discard' | 'escaped' | 'victory' | 'ko' | 'held' | `rival${number}`): void {
    const g = this.g;
    if (!g) return;
    const me = this.me;
    const ins = (cards: CardInst[]) => cards.map((c) => this.inspectable(c.def));
    const held: { heading: string; items: Inspectable[] }[] = [];
    g.city.forEach((v, i) => { if (v && v.captured.length) held.push({ heading: `Held by ${v.def.name} (${CITY_NAMES[i]})`, items: ins(v.captured) }); });
    if (g.mastermindHostages.length) held.push({ heading: `Held by ${g.mastermind.name}`, items: ins(g.mastermindHostages) });
    if (g.minions.length) held.push({ heading: `Next to ${g.mastermind.name} — fight from the top (last card first)`, items: ins([...g.minions].reverse()) });
    const heldN = held.reduce((n, h) => n + h.items.length, 0);
    const tabs = [
      { id: 'deck', label: `Deck ${me.deck.length}` }, { id: 'discard', label: `Discard ${me.discard.length}` },
      { id: 'victory', label: `${g.players.length > 1 ? 'Your ' : ''}Victory ${me.victory.length}` },
      // Rivals' Victory Piles are open information.
      ...g.players.slice(1).map((p) => ({ id: `rival${p.id}`, label: `${p.name} ${totalVP(g, p.id)} VP` })),
      { id: 'ko', label: `KO ${g.ko.length}` },
      { id: 'escaped', label: `Escape ${g.escaped.length}` }, { id: 'held', label: `Held by villains ${heldN}` },
    ].map((t) => ({ ...t, active: t.id === which }));
    const strikes = g.ko.filter((c) => c.def.kind === 'strike').length;
    const summary = [
      `Villain Deck ${g.villainDeck.length}`, `Hero Deck ${g.heroDeck.length}`, `Bystander Deck ${g.bystanderDeck.length}`, `Wound Deck ${g.woundsLeft}`,
      `Sidekicks ${g.sidekickLeft}`, `Support ${g.supportLeft}`,
      ...(g.scheme.insurgents.length ? [`Insurgent Deck ${g.scheme.insurgents.length}`] : []),
      `Master Strikes face up ${strikes}`,
      ...(g.scheme.aside ? [`Set aside: ${g.scheme.aside.def.name}`] : []),
    ].join(' · ');
    const opts = { tabs, onTab: (id: string) => this.showPile(id as typeof which), summary };
    if (which.startsWith('rival')) {
      const p = g.players[Number(which.slice(5))];
      if (!p) return;
      const cards = p.hand.length + p.deck.length + p.discard.length + p.played.length;
      this.hud.list(`${p.name}'s Victory Pile — ${totalVP(g, p.id)} VP`, ins(p.victory),
        { ...opts, summary: `${p.name} owns ${cards} cards (${p.hand.length} in hand). ${summary}`, empty: `${p.name} hasn't defeated or rescued anything yet.` });
      return;
    }
    switch (which) {
      case 'deck': this.hud.list(`Draw pile (${me.deck.length}) — order hidden`, ins([...me.deck].sort((a, b) => a.def.name.localeCompare(b.def.name))), opts); return;
      case 'discard': this.hud.list(`Discard pile (${me.discard.length})`, ins(me.discard), opts); return;
      case 'victory': this.hud.list(`Victory Pile (${me.victory.length}) — ${totalVP(g, 0)} VP`, ins(me.victory), opts); return;
      case 'escaped': this.hud.list(`Escape Pile (${g.escaped.length})`, ins(g.escaped), opts); return;
      case 'ko': {
        const kinds: [string, (c: CardInst) => boolean][] = [
          ['Heroes', (c) => c.def.kind === 'hero'], ['Master Strikes (face up)', (c) => c.def.kind === 'strike'],
          ['Bystanders', (c) => c.def.kind === 'bystander'], ['Scheme Twists', (c) => c.def.kind === 'twist'],
          ['Wounds', (c) => c.def.kind === 'wound'],
          ['Other', (c) => !['hero', 'strike', 'bystander', 'twist', 'wound'].includes(c.def.kind)],
        ];
        const sections = kinds.map(([h, f]) => ({ heading: `${h} (${g.ko.filter(f).length})`, items: ins(g.ko.filter(f)) }));
        if (g.koThisTurn.length) sections.unshift({ heading: `Heroes KO'd this turn (${g.koThisTurn.length})`, items: ins(g.koThisTurn.filter((c) => g.ko.includes(c))) });
        this.hud.list(`KO pile (${g.ko.length})`, [], { ...opts, sections });
        return;
      }
      case 'held': this.hud.list(`Held by villains (${heldN})`, [], { ...opts, sections: held, empty: 'No villain is holding any cards.' }); return;
    }
  }

  // ---------------------------------------------------------------- frame

  private update(rawDt: number): void {
    this.frame += 1;
    this.applyLayout();
    // fps + adaptive resolution
    this.fpsAcc += rawDt;
    this.fpsFrames += 1;
    if (this.fpsAcc >= 1) {
      this.fps = this.fpsFrames / this.fpsAcc;
      this.fpsAcc = 0;
      this.fpsFrames = 0;
      if (this.fps < 45 && this.screen === 'play' && !this.forcedQuality) {
        this.lowFpsTime += 1;
        if (this.lowFpsTime >= 3 && this.qLevel < 3) {
          this.setQuality(this.qLevel + 1);
          this.lowFpsTime = 0;
        }
      } else this.lowFpsTime = 0;
    }
    if (this.pausedForScreenshot) { this.publishDiagnostics(); return; }
    const dt = this.paused ? 0 : rawDt;
    const slow = this.fx.hitstop > 0 ? 0.08 : 1;
    this.time += dt;
    const t = this.reducedMotion ? 0 : this.time;

    for (let i = this.scheduled.length - 1; i >= 0; i -= 1) {
      if (this.scheduled[i].at <= this.time) {
        const s = this.scheduled.splice(i, 1)[0];
        s.fn();
      }
    }
    // show pending prompt after the visual sequence has caught up
    const g = this.g;
    // showPrompt is a no-op for the prompt already shown, and swaps in a new one when a prompt chains into another.
    const humanPrompt = !!g?.pending && (g.pending.player ?? 0) === 0;
    if (g?.pending && humanPrompt && this.screen === 'play' && (this.time >= this.seqUntil || this.hud.promptOpen())) this.hud.showPrompt(g.pending, (d) => this.inspectable(d), (uid) => this.zoneOf(uid));
    if (g && !humanPrompt && this.hud.promptOpen()) this.hud.closePrompt();
    this.driveAI();

    for (const v of this.views.values()) {
      v.update(dt * slow, t);
      if (v.layer === 'world' && v.busy && v.group.position.y > 0.25 && !this.reducedMotion && (this.frame & 1) === 0) {
        this.trailColor.set(v.def.kind === 'villain' ? '#ff3d5a' : v.def.kind === 'hero' ? FACTION_INFO[v.def.faction].color : '#b46bff');
        this.fx.trail(v.group.position.x, v.group.position.y, v.group.position.z, this.trailColor);
      }
      if (v.layer === 'world' && g?.city.some((c) => c?.uid === v.uid) && !v.busy) v.body.position.z = 0.03 + Math.sin(t * 1.6 + v.uid) * 0.025 + v.hover * 0.12;
    }
    for (const v of Object.values(this.staticViews)) v.update(dt, t);
    for (let i = this.dying.length - 1; i >= 0; i -= 1) {
      const v = this.dying[i];
      v.update(dt * slow, t);
      if (v.dead) { v.dispose(); this.dying.splice(i, 1); }
    }
    for (const p of [...this.cityPads, ...this.hqPads, ...this.miscPads]) p.uniforms.uTime.value = t;
    this.env.update(this.reducedMotion ? 0 : dt, t);
    this.fx.update(dt);

    // camera: title orbit, shake
    if (this.screen === 'title' || this.screen === 'loading') {
      this.titleOrbit += dt * 0.12;
      this.camera.position.set(Math.sin(this.titleOrbit) * 2.2, 2.4 + Math.sin(this.titleOrbit * 0.7) * 0.3, 8.8);
      this.camera.lookAt(Math.sin(this.titleOrbit * 0.5) * 3, 0.6, -30);
      this.camera.userData.shift = { x: 0, y: 0 };
      this.applyLensShift();
      this.camDirty = true;
    } else {
      const s = this.reducedMotion ? 0 : this.fx.shake * this.fx.shake * 0.12;
      this.camera.position.copy(this.camBase).add(this.shakeV.set(Math.sin(this.time * 47) * s, Math.cos(this.time * 41) * s, Math.sin(this.time * 37) * s * 0.5));
      this.camera.lookAt(this.camLook);
      if (this.camDirty) { this.fitCamera(); this.camDirty = false; }
      this.applyLensShift();
    }

    if (g && this.screen === 'play') {
      if (g.atk !== this.lastAtk || g.rec !== this.lastRec) {
        this.hud.update(g);
        this.lastAtk = g.atk;
        this.lastRec = g.rec;
      }
    }
    this.publishDiagnostics();
  }

  private camDirty = false;
  private qLevel = 0;
  private shakeV = new THREE.Vector3();
  private trailColor = new THREE.Color();
  private testSeed = 4242;
  private forcedQuality = false;

  /** 0 = full · 1 = DPR 1.5 · 2 = DPR 1, no MSAA · 3 = no bloom, no shadows. */
  private setQuality(level: number): void {
    this.qLevel = Math.max(0, Math.min(3, level));
    this.dprCap = [2, 1.5, 1, 1][this.qLevel];
    const rt = this.composer.renderTarget1 as THREE.WebGLRenderTarget;
    const samples = this.qLevel >= 2 ? 0 : this.quality === 'high' ? 4 : 2;
    rt.samples = samples;
    (this.composer.renderTarget2 as THREE.WebGLRenderTarget).samples = samples;
    this.bloom.enabled = this.qLevel < 3;
    this.renderer.shadowMap.enabled = this.qLevel < 3;
    this.env.key.castShadow = this.qLevel < 3;
    this.applyLayout(true);
  }

  private render(): void {
    this.renderer.info.reset();
    this.renderer.autoClear = true;
    this.grade.uniforms.uTime.value = this.reducedMotion ? 0 : Math.floor(this.time * 24) / 24;
    this.composer.render();
    if (this.screen === 'play' || this.screen === 'end') {
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(this.overlay, this.ortho);
    }
  }

  // ---------------------------------------------------------------- test hooks / diagnostics

  private installTestHooks(): void {
    window.__THREE_GAME_TEST_HOOKS__ = {
      seed: (value: number) => { this.testSeed = value; this.seed = value; },
      table: (rivals: number, finalBlow = false) => { this.table = { rivals: Math.max(0, Math.min(2, rivals)) as 0 | 1 | 2, finalBlow }; return true; },
      fast: (on: boolean) => { this.fast = on; return true; },
      // QA: let the bot play on until the Scheme reaches the "Evil wins soon" zone (level 1) or one step away (level 2).
      toDanger: (level = 1) => {
        const g = this.g;
        if (!g) return null;
        for (let guard = 0; guard < 6000 && g.phase === 'main' && (evilWarning(g)?.level ?? 0) < level; guard += 1) {
          if (!g.pending && g.cur === 0 && g.played.length === 0 && g.hand.length > 0) { endTurn(g); continue; }
          botStep(g);
        }
        for (let k = 0; k < 20 && g.pending && g.phase === 'main'; k += 1) botStep(g); // answer any open prompt so the board is visible
        drainEvents(g);
        this.clearViews();
        this.reconcile(true);
        this.hud.update(g);
        return { phase: g.phase, turn: g.turn, warning: evilWarning(g) };
      },
      players: () => this.g?.players.map((p) => ({ name: p.name, vp: totalVP(this.g!, p.id), hand: p.hand.length, deck: p.deck.length, discard: p.discard.length })) ?? [],
      startWith: (setup: Partial<Setup>) => {
        this.hud.clearBanner();
        this.seed = this.testSeed;
        this.lastSetup = { ...randomSetup(this.testSeed), ...setup } as Setup;
        this.startRun(!!setup.epic);
        return true;
      },
      setState: (name: string) => {
        if (name === 'title') { this.toTitle(); return { state: name }; }
        const known = ['active-play', 'hard', 'epic', 'random', 'midgame', 'complete', 'defeat', 'prompt', 'fightable'];
        if (!known.includes(name)) throw new Error(`Unknown test state: ${name}`);
        this.hud.clearBanner();
        this.seed = this.testSeed;
        this.lastSetup = name === 'random' ? randomSetup(this.testSeed) : null;
        this.startRun(name === 'hard' || name === 'epic');
        const g = this.g!;
        if (name === 'fightable') {
          // advance with the bot until a turn where playing the hand lets us fight something
          for (let guard = 0; guard < 4000 && g.phase === 'main'; guard += 1) {
            if (!g.pending && g.played.length === 0 && g.hand.length > 0 && g.turn > 2) {
              playAll(g);
              if (g.city.some((c, i) => c && canFightVillain(g, i))) break;
            }
            botStep(g);
          }
          drainEvents(g);
          this.clearViews();
          this.reconcile(true);
          this.hud.update(g);
        }
        if (name === 'defeat') {
          // Never fight: just end turns until the city falls.
          for (let guard = 0; guard < 4000 && g.phase === 'main'; guard += 1) {
            if (g.pending?.choices?.length) resolveChoice(g, g.pending.choices[g.pending.choices.length - 1].id);
            else if (g.pending) resolvePrompt(g, g.pending.options[0]?.uid ?? null);
            else endTurn(g);
          }
          drainEvents(g);
          this.clearViews();
          this.reconcile(true);
          this.hud.update(g);
          this.finish(g.phase === 'won' ? 'won' : g.phase === 'tie' ? 'tie' : 'lost');
        }
        if (name === 'midgame' || name === 'complete' || name === 'prompt') {
          let guard = 0;
          const stopAt = name === 'midgame' ? 7 : 999;
          while (g.phase === 'main' && g.turn < stopAt && guard++ < 4000) {
            if (name === 'prompt' && g.pending) break;
            botStep(g);
          }
          drainEvents(g);
          this.clearViews();
          this.reconcile(true);
          this.hud.update(g);
          if (name === 'complete') this.finish(g.phase === 'won' ? 'won' : g.phase === 'tie' ? 'tie' : 'lost');
        }
        return { state: name, phase: g.phase, turn: g.turn };
      },
      setPausedForScreenshot: (paused: boolean) => {
        if (paused && !this.pausedForScreenshot) { this.hud.clearBanner(); this.env.update(0, this.time); this.render(); }
        this.pausedForScreenshot = paused;
      },
      setReducedMotion: (enabled: boolean) => { this.reducedMotion = enabled; },
      hideDebugUi: () => undefined,
      fxDemo: (name: string) => {
        // Fires one Priority-1 effect at a representative spot, without touching game state (QA only).
        if (!this.g || this.screen !== 'play') return false;
        const L = this.layout;
        const hq = (i: number) => new THREE.Vector3(L.hq[i].x, 0, L.hq[i].z);
        const d = this.hud.discardScreenPos();
        switch (name) {
          case 'freeze': this.audio.freeze(); [0, 1, 2, 3, 4].forEach((i) => this.fx.frost(hq(i), i * 0.07)); break;
          case 'thaw': this.audio.thaw(); this.fx.thawBurst(hq(2)); break;
          case 'burn': this.audio.burn(); this.fx.burn(hq(1)); break;
          case 'dust': this.audio.slide(); this.fx.dust(new THREE.Vector3(L.city[2].x, 0, L.city[2].z)); break;
          case 'shield': this.audio.shield(); this.fx.shieldBlock(new THREE.Vector3(L.mastermind.x, 0.4, L.mastermind.z), this.screenToWorld(this.m.W / 2, this.m.handY, 1.5)); break;
          case 'power': this.audio.power('covert'); this.comic.power(this.m.W * 0.4, this.m.H * 0.6, FACTION_INFO.covert.color, FACTION_INFO.covert.glyph); break;
          case 'ko': this.audio.koRip(); this.comic.scraps(d.x + 40, d.y - 50, FACTION_INFO.strength.color); break;
          default: return false;
        }
        return true;
      },
      botLive: () => {
        const g = this.g;
        if (!g || this.screen !== 'play' || g.phase !== 'main') return g?.phase;
        this.act(() => botStep(g));
        return g.phase;
      },
      bot: (steps: number) => {
        // Fast-forward through rules only (no per-step animation), then snap visuals.
        const g = this.g;
        if (!g || this.screen !== 'play') return g?.phase;
        for (let i = 0; i < steps && g.phase === 'main'; i += 1) botStep(g);
        drainEvents(g);
        this.clearViews();
        this.reconcile(true);
        this.hud.update(g);
        if (g.phase !== 'main') this.finish(g.phase === 'won' ? 'won' : g.phase === 'tie' ? 'tie' : 'lost');
        return g.phase;
      },
      teamDemo: () => {
        // Adds an Aegis League team-trigger card plus one other Aegis League hero to the hand.
        const g = this.g;
        if (!g || this.screen !== 'play') return false;
        const aegis = heroSet('paragon').cards;
        const trig = aegis.find((c) => c.name === 'Last of the Sunborn');
        const mate = aegis.find((c) => c !== trig && !/\[aegis\]:/.test(c.text));
        if (!trig || !mate) return false;
        debugAddToHand(g, trig);
        debugAddToHand(g, mate);
        this.reconcile(true);
        this.hud.update(g);
        return true;
      },
      addToHand: (ids: string[]) => {
        const g = this.g;
        if (!g || this.screen !== 'play') return false;
        for (const id of ids) { const d = HEROES_BY_ID.get(id); if (d) debugAddToHand(g, d); }
        this.reconcile(true);
        this.hud.update(g);
        return true;
      },
      heldInfo: () => {
        const g = this.g;
        if (!g) return null;
        return { held: g.city.reduce((n, v) => n + (v?.captured.length ?? 0), 0) + g.mastermindHostages.length + g.minions.length, phase: g.phase };
      },
      handInfo: () => (this.g?.hand ?? []).map((c) => ({
        name: c.def.name, team: c.def.kind === 'hero' ? c.def.team : null, triggers: this.g ? teamTriggers(this.g, c) : [],
        powers: this.g ? powerTriggers(this.g, c) : [],
      })),
      act: (name: string, arg?: number) => {
        const g = this.g;
        if (!g) return false;
        const map: Record<string, Target> = { mastermind: { kind: 'mastermind' }, support: { kind: 'support' }, sidekick: { kind: 'sidekick' } };
        if (name === 'play') { const c = g.hand[arg ?? 0]; if (c) this.activate({ kind: 'hand', uid: c.uid }); }
        else if (name === 'playAll') this.act(() => playAll(g) > 0);
        else if (name === 'end') this.act(() => endTurn(g));
        else if (name === 'fight') this.activate({ kind: 'city', index: arg ?? 0 });
        else if (name === 'recruit') this.activate({ kind: 'hq', index: arg ?? 0 });
        else if (map[name]) this.activate(map[name]);
        return true;
      },
      screenPos: (what: string, index = 0) => this.screenPos(what, index),
    } as ThreeGameTestHooks;
  }

  private screenPos(what: string, index: number): { x: number; y: number } | null {
    const g = this.g;
    if (!g) return null;
    let v: CardView | null = null;
    if (what === 'hand') v = g.hand[index] ? this.views.get(g.hand[index].uid) ?? null : null;
    else if (what === 'city') v = this.viewFor({ kind: 'city', index });
    else if (what === 'hq') v = this.viewFor({ kind: 'hq', index });
    else if (what === 'mastermind') v = this.staticViews.mastermind;
    if (!v) return null;
    if (v.layer === 'overlay') return { x: v.group.position.x, y: this.m.H - v.group.position.y };
    const p = v.group.position.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * this.m.W, y: ((1 - p.y) / 2) * this.m.H };
  }

  private publishDiagnostics(): void {
    const info = this.renderer.info;
    const g = this.g;
    window.__THREE_GAME_DIAGNOSTICS__ = {
      frame: this.frame,
      elapsed: this.time,
      score: g ? soloScore(g).total : 0,
      targetScore: 4,
      complete: g?.phase === 'won',
      screen: this.screen,
      fps: Math.round(this.fps),
      dprCap: this.dprCap,
      quality: this.qLevel,
      dying: this.dying.length,
      scheduled: this.scheduled.length,
      game: g ? {
        phase: g.phase, turn: g.turn, atk: g.atk, rec: g.rec, hand: g.players[0].hand.length, deck: g.players[0].deck.length, discard: g.players[0].discard.length, cur: g.cur, players: g.players.length, pendingFor: g.pending?.player ?? null, seqLeft: +(this.seqUntil - this.time).toFixed(2), aiLeft: +(this.aiAt - this.time).toFixed(2), banner: this.hud.modalOpen(),
        city: g.city.map((c) => (c ? `${c.def.name}:${villainStrength(g, c)}` : null)), twists: g.twists, escaped: g.escaped.length,
        hope: g.hope, mastermind: g.mastermind.name, scheme: g.schemeDef.name, minions: g.minions.length, frozen: g.frozen.filter(Boolean).length,
        tactics: g.tactics.length, pending: g.pending?.title ?? null, views: this.views.size,
      } : null,
      player: { position: { x: 0, y: 0, z: 0 }, speed: 0 },
      renderer: { calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures },
      canvas: { clientWidth: this.canvas.clientWidth, clientHeight: this.canvas.clientHeight, width: this.canvas.width, height: this.canvas.height, dpr: Math.min(window.devicePixelRatio || 1, this.dprCap) },
    };
  }
}
