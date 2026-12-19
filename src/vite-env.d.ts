/// <reference types="vite/client" />

interface ThreeGameDiagnostics {
  frame: number;
  elapsed: number;
  score: number;
  targetScore: number;
  complete: boolean;
  screen?: string;
  [key: string]: unknown;
  fps?: number;
  dprCap?: number;
  game?: Record<string, unknown> | null;
  player: {
    position: { x: number; y: number; z: number };
    speed: number;
  };
  renderer: {
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
  };
  canvas: {
    clientWidth: number;
    clientHeight: number;
    width: number;
    height: number;
    dpr: number;
  };
}

interface ThreeGameTestHooks {
  /** Re-seed the game RNG; all gameplay randomness must flow through it. */
  seed(value: number): void | Promise<void>;
  /** Acknowledge after setup/assets are ready; throw for unknown states. */
  setState(name: string): { state: string } | Promise<{ state: string }>;
  table?(rivals: number, finalBlow?: boolean): boolean;
  /** Start a game with these setup fields (the rest random from the test seed). */
  startWith?(setup: Record<string, unknown>): boolean;
  fast?(on: boolean): boolean;
  toDanger?(level?: number): unknown;
  players?(): { name: string; vp: number; hand: number; deck: number; discard: number }[];
  /** Stop simulation/state transitions immediately; keep rendering. Await optional synchronization. */
  setPausedForScreenshot(paused: boolean): void | Promise<void>;
  /** Stabilize ambient/idle visuals without requiring an unpaused simulation tick. */
  setReducedMotion(enabled: boolean): void | Promise<void>;
  /** Hide debug UI (lil-gui) before capturing. */
  hideDebugUi(hidden: boolean): void | Promise<void>;
  bot?(steps: number): unknown;
  /** One bot decision through the normal animated path (events drive VFX/SFX). Returns the phase. */
  botLive?(): unknown;
  /** Fire one named effect in place (freeze, thaw, burn, dust, shield, power, ko) for visual QA. */
  fxDemo?(name: string): boolean;
  act?(name: string, arg?: number): unknown;
  /** Debug: add hero cards by id to the hand (for badge QA). */
  addToHand?(ids: string[]): boolean;
  screenPos?(what: string, index?: number): { x: number; y: number } | null;
}

interface Window {
  __THREE_GAME_DIAGNOSTICS__?: ThreeGameDiagnostics;
  __THREE_GAME_TEST_HOOKS__?: ThreeGameTestHooks;
}
