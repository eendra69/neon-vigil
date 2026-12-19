import { FACTION_INFO, plainText, type CardDef } from '../game/cards';
import { cardImageURL } from '../render/CardArt';
import type { GameState, Prompt, Setup } from '../game/rules';
import { HENCHMEN_GROUPS, HERO_SETS, MASTERMINDS, SCHEMES, VILLAIN_GROUPS, soloScore, specialActions, standings, totalVP } from '../game/rules';

/** Table options chosen on the title screen. */
export interface TableOptions { rivals: 0 | 1 | 2; finalBlow: boolean }

/** How a game ended, from the human's point of view. */
export type Outcome = 'won' | 'lost' | 'tie';

export interface Inspectable { def: CardDef }

export interface HudCallbacks {
  onPlayAll(): void;
  onEnd(): void;
  onRecover(): void;
  onPrompt(uid: number | null): void;
  onChoice(id: string | null): void;
  onSpecial(id: string): void;
  onStart(epic: boolean, setup: Partial<Setup> | null, rulebook: boolean, table: TableOptions): void;
  /** Speed up (or stop speeding up) the rivals' turns. */
  onFastForward(on: boolean): void;
  onRestart(): void;
  onQuit(): void;
  onPause(paused: boolean): void;
  onSound(muted: boolean): void;
  onVolumes(music: number, sfx: number): void;
  onMotion(reduced: boolean): void;
  onInspectAction(target: unknown): void;
  onEvilAlert(): void;
  uiSound(): void;
  onDeckList(which: 'deck' | 'discard' | 'escaped' | 'victory' | 'ko' | `rival${number}`): void;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
};

function subtitle(def: CardDef): string {
  switch (def.kind) {
    case 'hero': return `${def.hero} · ${FACTION_INFO[def.faction].label}${def.rarity === 'transformed' ? ' · Transformed' : ` · Cost ${def.cost}`}`;
    case 'villain': return `${def.henchman ? 'Henchman' : def.group} · Strength ${def.strength}${def.strengthPlus ? '+' : ''} · ${def.vp} VP`;
    case 'mastermind': return `Mastermind${def.epic ? ' · Epic' : ''} · Strength ${def.strength}${def.strengthPlus ? '+' : ''}`;
    case 'scheme': return `Scheme · ${def.twists} Twists`;
    case 'tactic': return `Mastermind Tactic · ${def.vp} VP`;
    case 'bystander': return 'Bystander · 1 VP';
    default: return def.kind;
  }
}

export class Hud {
  private bannerTimer = 0;
  private toastTimer = 0;
  private muted = false;
  private currentPrompt: Prompt | null = null;
  private inspectTarget: unknown = null;
  private lastVP = -1;
  private lastAtk = -1;
  private lastRec = -1;

  constructor(private readonly cb: HudCallbacks) {
    const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { cb.uiSound(); fn(); });
    click('btn-playall', () => cb.onPlayAll());
    click('btn-end', () => cb.onEnd());
    click('btn-recover', () => cb.onRecover());
    click('prompt-skip', () => { if (this.currentPrompt?.choices?.length) cb.onChoice(null); else cb.onPrompt(null); });
    const diff = $<HTMLSelectElement>('opt-diff');
    const saved = localStorage.getItem('nv-diff');
    if (saved && [...diff.options].some((o) => o.value === saved)) diff.value = saved;
    diff.addEventListener('change', () => localStorage.setItem('nv-diff', diff.value));
    const epic = () => diff.value.startsWith('epic');
    const rb = () => diff.value.endsWith('rulebook');
    const mode = $<HTMLSelectElement>('opt-mode');
    const fb = $<HTMLInputElement>('opt-finalblow');
    const savedMode = localStorage.getItem('nv-mode');
    if (savedMode && [...mode.options].some((o) => o.value === savedMode)) mode.value = savedMode;
    fb.checked = localStorage.getItem('nv-finalblow') === '1';
    const syncMode = () => { $('opt-finalblow-wrap').hidden = mode.value === '0'; this.titleLines(); };
    mode.addEventListener('change', () => { localStorage.setItem('nv-mode', mode.value); syncMode(); });
    fb.addEventListener('change', () => localStorage.setItem('nv-finalblow', fb.checked ? '1' : '0'));
    syncMode();
    const table = (): TableOptions => ({ rivals: Number(mode.value) as 0 | 1 | 2, finalBlow: mode.value !== '0' && fb.checked });
    click('title-play', () => cb.onStart(epic(), null, rb(), table()));
    click('title-random', () => cb.onStart(epic(), this.rollSetup(), rb(), table()));
    click('title-custom', () => this.open('modal-setup'));
    click('setup-close', () => this.close('modal-setup'));
    click('setup-go', () => { this.close('modal-setup'); cb.onStart(epic(), this.customSetup(), rb(), table()); });
    const ff = $('btn-ff');
    ff.addEventListener('click', () => { cb.uiSound(); const on = !ff.classList.contains('on'); ff.classList.toggle('on', on); ff.setAttribute('aria-pressed', String(on)); cb.onFastForward(on); });
    $('scoreboard').addEventListener('click', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('[data-seat]');
      if (!row) return;
      cb.uiSound();
      const seat = Number(row.dataset.seat);
      cb.onDeckList(seat === 0 ? 'victory' : `rival${seat}`);
    });
    this.fillSetupSelects();
    click('title-howto', () => this.open('modal-howto'));
    click('howto-close', () => this.close('modal-howto'));
    click('btn-menu', () => this.togglePause());
    click('pause-resume', () => this.togglePause(false));
    click('pause-howto', () => this.open('modal-howto'));
    click('pause-restart', () => { this.togglePause(false); cb.onRestart(); });
    click('pause-quit', () => { this.togglePause(false); cb.onQuit(); });
    click('end-again', () => cb.onRestart());
    click('end-title-btn', () => cb.onQuit());
    click('inspect-close', () => this.close('modal-inspect'));
    click('inspect-action', () => { this.close('modal-inspect'); cb.onInspectAction(this.inspectTarget); });
    click('evil-alert', () => { cb.uiSound(); cb.onEvilAlert(); });
    click('list-close', () => this.close('modal-list'));
    click('btn-log', () => this.open('modal-log'));
    click('log-close', () => this.close('modal-log'));
    click('btn-deck', () => cb.onDeckList('deck'));
    click('btn-discard', () => cb.onDeckList('discard'));
    click('btn-victory', () => cb.onDeckList('victory'));
    click('btn-ko', () => cb.onDeckList('ko'));
    click('btn-sound', () => {
      this.muted = !this.muted;
      $('btn-sound').classList.toggle('off', this.muted);
      cb.onSound(this.muted);
    });
    const vols = () => cb.onVolumes(Number($<HTMLInputElement>('vol-music').value), Number($<HTMLInputElement>('vol-sfx').value));
    $('vol-music').addEventListener('input', vols);
    $('vol-sfx').addEventListener('input', vols);
    $<HTMLInputElement>('opt-motion').addEventListener('change', (e) => cb.onMotion((e.target as HTMLInputElement).checked));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      $<HTMLInputElement>('opt-motion').checked = true;
      cb.onMotion(true);
    }
    // backdrop click closes info modals
    for (const id of ['modal-inspect', 'modal-list', 'modal-log', 'modal-howto', 'modal-setup']) {
      $(id).addEventListener('click', (e) => { if (e.target === e.currentTarget) this.close(id); });
    }
    $('modal-pause').addEventListener('click', (e) => { if (e.target === e.currentTarget) this.togglePause(false); });
    $('confirm-ok').addEventListener('click', () => { cb.uiSound(); const fn = this.confirmYes; this.closeConfirm(); fn?.(); });
    $('confirm-cancel').addEventListener('click', () => { cb.uiSound(); this.closeConfirm(); });
    $('modal-confirm').addEventListener('click', (e) => { if (e.target === e.currentTarget) this.closeConfirm(); });
    this.buildPips('twist-pips', 6);
    this.buildPips('tactic-pips', 4);
    const track = $('hope-track');
    for (let v = -3; v <= 3; v += 1) {
      const seg = document.createElement('span');
      seg.className = `seg ${v < 0 ? 'fear' : v > 0 ? 'hope' : 'mid'}`;
      seg.dataset.v = String(v);
      track.appendChild(seg);
    }
  }

  private rollSetup(): Partial<Setup> {
    const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
    const heroes = HERO_SETS.map((h) => h.id).sort(() => Math.random() - 0.5).slice(0, 3);
    return { mastermind: pick(MASTERMINDS.filter((m) => !m.epic)).baseId, scheme: pick(SCHEMES).id, heroes, villains: [pick(VILLAIN_GROUPS).id], henchmen: pick(HENCHMEN_GROUPS).id };
  }

  private fillSetupSelects(): void {
    const fill = (id: string, items: { id: string; name: string }[]) => {
      $<HTMLSelectElement>(id).innerHTML = `<option value="">Random</option>${items.map((i) => `<option value="${i.id}">${i.name}</option>`).join('')}`;
    };
    fill('sel-mm', MASTERMINDS.filter((m) => !m.epic).map((m) => ({ id: m.baseId, name: m.name })));
    fill('sel-scheme', SCHEMES);
    fill('sel-villain', VILLAIN_GROUPS);
    fill('sel-hench', HENCHMEN_GROUPS);
    for (let i = 0; i < 3; i += 1) fill(`sel-h${i}`, HERO_SETS);
  }

  private customSetup(): Partial<Setup> {
    const r = this.rollSetup();
    const v = (id: string) => $<HTMLSelectElement>(id).value;
    const chosen = [0, 1, 2].map((i) => v(`sel-h${i}`)).filter(Boolean);
    const heroes = [...new Set(chosen)];
    for (const h of r.heroes!) if (heroes.length < 3 && !heroes.includes(h)) heroes.push(h);
    return { mastermind: v('sel-mm') || r.mastermind, scheme: v('sel-scheme') || r.scheme, villains: [v('sel-villain') || r.villains![0]], henchmen: v('sel-hench') || r.henchmen, heroes };
  }

  hopePulse(): void {
    const t = $('hope-track');
    t.classList.remove('bump');
    void t.offsetWidth;
    t.classList.add('bump');
  }

  private buildPips(id: string, n: number): void {
    const el = $(id);
    el.innerHTML = '';
    for (let i = 0; i < n; i += 1) {
      const p = document.createElement('span');
      p.className = `pip${i === n - 1 && id !== 'tactic-pips' ? ' last' : ''}`;
      el.appendChild(p);
    }
  }

  private open(id: string): void { $(id).hidden = false; }
  private close(id: string): void { $(id).hidden = true; }

  private confirmYes: (() => void) | null = null;

  /** A yes/no question with a highlighted answer (e.g. "Recover?"). The OK button gets focus so Enter confirms. */
  confirm(title: string, html: string, okLabel: string, onYes: () => void): void {
    $('confirm-title').textContent = title;
    $('confirm-text').innerHTML = html;
    $('confirm-ok').textContent = okLabel;
    this.confirmYes = onYes;
    this.open('modal-confirm');
    $('confirm-ok').focus();
  }

  confirmOpen(): boolean { return !$('modal-confirm').hidden; }

  closeConfirm(): void { this.confirmYes = null; this.close('modal-confirm'); }

  modalOpen(): boolean {
    return ['modal-confirm', 'modal-prompt', 'modal-inspect', 'modal-list', 'modal-pause', 'modal-howto', 'modal-log', 'modal-setup'].some((id) => !$(id).hidden);
  }

  hideLoading(): void { $('screen-loading').hidden = true; }

  showTitle(): void {
    this.confirmYes = null;
    for (const id of ['hud-top', 'hud-bottom', 'screen-end', 'modal-prompt', 'modal-inspect', 'modal-list', 'modal-pause', 'modal-confirm', 'evil-alert']) $(id).hidden = true;
    document.body.classList.remove('evil-alert');
    $('screen-title').hidden = false;
    const b = Number(localStorage.getItem('nv-best') ?? 0);
    const bh = Number(localStorage.getItem('nv-best-hard') ?? 0);
    $('best-line').textContent = b || bh ? `Best solo victory · ${b} pts${bh ? ` · Epic ${bh} pts` : ''}` : '';
    this.titleLines();
    $('vignette').classList.remove('on');
    $('scoreboard').hidden = true;
    $('rival-turn').hidden = true;
  }

  private titleLines(): void {
    const rivals = Number($<HTMLSelectElement>('opt-mode').value);
    $('setup-line').textContent = rivals
      ? `First Game vs ${rivals} AI rival${rivals > 1 ? 's' : ''}: Commander Rime · Poison the Water Supply · ${rivals + 1} Villain Groups · 5 Heroes. Most VP wins — if evil wins, nobody does.`
      : 'First Game: Commander Rime · Poison the Water Supply · Paragon, Nocturne, Valkyr';
  }

  showPlay(g: GameState): void {
    $('screen-title').hidden = true;
    $('screen-end').hidden = true;
    $('hud-top').hidden = false;
    $('hud-bottom').hidden = false;
    this.buildPips('twist-pips', g.maxTwists);
    $('twist-row').title = `${g.schemeDef.name}: ${g.schemeDef.evilText}`;
    this.lastVP = -1;
    $('scoreboard').hidden = g.players.length < 2;
    $('scoreboard').dataset.key = '';
    $('btn-ff').classList.remove('on');
    this.update(g);
  }

  /** Multiplayer end screen: podium by VP (rulebook p.2), or "nobody wins" if evil won. */
  private showStandings(outcome: Outcome, g: GameState): void {
    const panel = document.querySelector('.panel.end')!;
    const st = standings(g);
    const me = st.find((r) => r.seat === 0)!;
    const winners = st.filter((r) => r.place === 1);
    const iWon = outcome !== 'lost' && me.place === 1;
    panel.classList.toggle('win', iWon);
    panel.classList.toggle('lose', !iWon);
    $('end-kicker').textContent = `${outcome === 'won' ? 'Mastermind defeated' : outcome === 'tie' ? 'Tie with evil' : 'Evil wins'} · Turn ${g.turn}${g.setup.epic ? ' · Epic' : ''}${g.settings.difficulty === 'rulebook' ? ' · Rulebook' : ''}`;
    $('end-title').textContent = outcome === 'lost' ? 'Nobody Wins' : iWon ? (winners.length > 1 ? 'Shared Top Spot' : 'You Win!') : `${winners.map((w) => w.name).join(' & ')} Win${winners.length > 1 ? '' : 's'}`;
    $('end-reason').textContent = outcome === 'lost'
      ? `${g.lossReason} When evil wins, Victory Points don't count.`
      : `${outcome === 'won' ? `${g.mastermind.name} is defeated.` : g.lossReason.replace('Stalemate — ', '') + ' Good and evil tie.'} The most Victory Points wins.`;
    const medal = ['🥇', '🥈', '🥉'];
    $('end-stats').innerHTML = `<ol class="standings">${st.map((r) => `<li class="${r.seat === 0 ? 'me' : ''}${outcome === 'lost' ? ' void' : ''}">
      <span class="place">${outcome === 'lost' ? '—' : medal[r.place - 1] ?? r.place}</span>
      <span class="who">${r.name}</span>
      <span class="vp"><strong>${r.vp}</strong> VP</span>
      <span class="detail">${r.villains} Villains · ${r.bystanders} Bystanders · ${r.tactics} Tactics${r.wounds ? ` · ${r.wounds} Wound${r.wounds > 1 ? 's' : ''}` : ''}</span></li>`).join('')}</ol>`;
    $('screen-end').hidden = false;
    $('hud-bottom').hidden = true;
    $('rival-turn').hidden = true;
    this.closePrompt();
  }

  showEnd(outcome: Outcome, g: GameState, vp: number, best: number): void {
    if (g.players.length > 1) { this.showStandings(outcome, g); return; }
    const won = outcome === 'won';
    const panel = document.querySelector('.panel.end')!;
    panel.classList.toggle('win', won);
    panel.classList.toggle('lose', !won);
    const stale = !won && g.lossReason.startsWith('Stalemate');
    $('end-kicker').textContent = `${won ? 'Victory' : stale ? 'Stalemate' : 'Defeat'} · Turn ${g.turn}${g.setup.epic ? ' · Epic' : ''}${g.settings.difficulty === 'rulebook' ? ' · Rulebook' : ''}`;
    $('end-title').textContent = won ? 'Halcyon Holds' : stale ? 'The Night Ends' : 'Evil Wins';
    $('end-reason').textContent = won ? `${g.mastermind.name} is defeated. ${g.schemeDef.name} is foiled.` : g.lossReason;
    const sc = soloScore(g);
    const rating = !won ? '—' : sc.total >= 50 ? 'S' : sc.total >= 38 ? 'A' : sc.total >= 26 ? 'B' : 'C';
    const stats: [string, string | number][] = [
      ['Victory Pts', vp], [`${sc.twists} Twist${sc.twists === 1 ? '' : 's'} × 3`, -3 * sc.twists], ['Escapes', -(sc.villains + sc.bystanders)],
      ['Score', sc.total], ['Rating', rating], ['Best', best || '—'],
    ];
    $('end-stats').innerHTML = stats.map(([k, v]) => `<div class="stat"><strong>${v}</strong><span>${k}</span></div>`).join('');
    $('screen-end').hidden = false;
    $('hud-bottom').hidden = true;
    this.closePrompt();
  }

  setMetrics(handTop: number, barH: number, portrait: boolean): void {
    const r = document.documentElement.style;
    r.setProperty('--hand-top', `${handTop}px`);
    r.setProperty('--bar-h', `${barH}px`);
    document.body.classList.toggle('portrait', portrait);
  }

  update(g: GameState): void {
    const set = (id: string, v: string | number) => { const el = $(id); if (el.textContent !== String(v)) el.textContent = String(v); };
    // The HUD always shows the human's own piles (seat 0), whoever's turn it is.
    const me = g.players[0];
    const myTurn = g.cur === 0;
    set('turn-value', g.turn);
    const vp = totalVP(g, 0);
    if (vp !== this.lastVP) { set('vp-value', vp); this.lastVP = vp; }
    set('ko-value', g.ko.length);
    set('vp-count', `${me.victory.length} card${me.victory.length === 1 ? '' : 's'}`);
    set('deck-value', me.deck.length);
    set('discard-value', me.discard.length);
    this.updateScoreboard(g);
    document.body.classList.toggle('rival-turn', !myTurn && g.phase === 'main');
    // Versus: your VP lives in the scoreboard next to your rivals', so the top panel drops its copy.
    document.body.classList.toggle('versus', g.players.length > 1);
    $('rival-turn').hidden = myTurn || g.phase !== 'main';
    if (!myTurn) set('rival-turn-name', `${g.players[g.cur].name} is playing…`);
    if (g.atk !== this.lastAtk) { set('atk-value', g.atk); this.bump('atk-value'); this.lastAtk = g.atk; }
    if (g.rec !== this.lastRec) { set('rec-value', g.rec); this.bump('rec-value'); this.lastRec = g.rec; }
    const pips = (id: string, n: number) => $(id).querySelectorAll('.pip').forEach((p, i) => p.classList.toggle('on', i < n));
    pips('twist-pips', g.twists);
    $('hope-track').querySelectorAll<HTMLElement>('.seg').forEach((seg) => {
      const v = Number(seg.dataset.v);
      seg.classList.toggle('on', (v > 0 && g.hope >= v) || (v < 0 && g.hope <= v));
    });
    set('hope-label', g.hope > 0 ? `Hope ${g.hope}` : g.hope < 0 ? `Fear ${-g.hope}` : 'Hope 0');
    set('scheme-status', g.schemeDef.status?.(g) ?? '');
    pips('tactic-pips', g.tactics.length);
    const idle = myTurn && g.phase === 'main' && !g.pending && g.queue.length === 0;
    const heroes = me.hand.some((c) => c.def.kind === 'hero');
    $<HTMLButtonElement>('btn-playall').disabled = !idle || !heroes;
    $<HTMLButtonElement>('btn-end').disabled = !idle;
    $('btn-end').classList.toggle('urge', idle && !heroes && g.atk < 3 && g.rec < 2);
    const canRec = idle && !g.actedThisTurn && me.hand.some((c) => c.def.kind === 'wound');
    $('btn-recover').hidden = !canRec;
    const sp = myTurn ? specialActions(g).filter((a) => a.enabled || a.id !== 'crime' || g.atk >= 1) : [];
    const spKey = sp.map((a) => `${a.id}:${a.enabled}:${a.label}`).join('|') + (idle ? '' : '#busy');
    const box = $('specials');
    if (box.dataset.key !== spKey) {
      box.dataset.key = spKey;
      box.innerHTML = '';
      for (const a of sp) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'act ghost';
        b.textContent = a.label;
        b.title = a.detail;
        b.disabled = !a.enabled || !idle;
        b.addEventListener('click', () => { this.cb.uiSound(); this.cb.onSpecial(a.id); });
        box.appendChild(b);
      }
    }
    $('log-list').innerHTML = g.log.slice().reverse().map((l) => `<li>${l}</li>`).join('');
  }

  /** One row per player: name, VP, cards, Wounds; the active player is highlighted. */
  private updateScoreboard(g: GameState): void {
    const box = $('scoreboard');
    if (g.players.length < 2) { box.hidden = true; return; }
    const st = standings(g);
    const lead = st[0].vp > 0 ? st.filter((r) => r.place === 1).map((r) => r.seat) : [];
    const rows = g.players.map((p) => {
      const r = st.find((x) => x.seat === p.id)!;
      const style = p.ai ? { hero: 'Hero-minded', balanced: 'Opportunist', hunter: 'VP Hunter' }[p.style] : '';
      return { p, r, style, active: g.cur === p.id && g.phase === 'main', lead: lead.includes(p.id) };
    });
    const key = JSON.stringify(rows.map((x) => [x.r.vp, x.p.victory.length, x.p.hand.length, x.p.deck.length + x.p.discard.length, x.r.wounds, x.active, x.lead]));
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.innerHTML = rows.map(({ p, r, style, active, lead: l }) => `<button type="button" class="seat${active ? ' active' : ''}${p.id === 0 ? ' me' : ''}${l ? ' lead' : ''}" data-seat="${p.id}"
      title="${p.name}${style ? ` (AI · ${style})` : ''} — ${r.vp} VP · ${p.hand.length} in hand · ${p.deck.length + p.discard.length + p.hand.length + p.played.length} cards owned${r.wounds ? ` · ${r.wounds} Wound${r.wounds > 1 ? 's' : ''}` : ''} · ${p.victory.length} cards in Victory Pile. Tap to see it."
      aria-label="${p.name}: ${r.vp} Victory Points${active ? ', playing now' : ''}">
      <span class="dot"></span><span class="nm">${p.id === 0 ? 'You' : p.name}</span><strong class="pts">${r.vp}</strong><span class="u">VP</span><span class="vc">${p.victory.length}<i>${p.victory.length === 1 ? 'card' : 'cards'}</i></span>${r.wounds ? `<span class="w" title="${r.wounds} Wound${r.wounds > 1 ? 's' : ''}" aria-hidden="true"><svg viewBox="0 0 24 24"><g transform="rotate(-45 12 12)"><rect x="2" y="8" width="20" height="8" rx="4"/><rect x="9" y="8" width="6" height="8" class="pad"/></g></svg>${r.wounds}</span>` : ''}</button>`).join('');
  }

  /** Screen position of a player's scoreboard row (where their cards fly to). */
  seatScreenPos(seat: number): { x: number; y: number } {
    const el = document.querySelector<HTMLElement>(`#scoreboard [data-seat="${seat}"]`);
    if (!el || $('scoreboard').hidden) return { x: window.innerWidth - 80, y: 90 };
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  private bump(id: string): void {
    const res = $(id).parentElement!;
    res.classList.remove('bump');
    void res.offsetWidth;
    res.classList.add('bump');
  }

  clearBanner(): void {
    window.clearTimeout(this.bannerTimer);
    $('banner').classList.remove('show');
  }

  banner(kicker: string, title: string, color: string, dur = 1.3): void {
    const b = $('banner');
    b.style.setProperty('--bc', color);
    $('banner-kicker').textContent = kicker;
    $('banner-title').textContent = title;
    b.classList.add('show');
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => b.classList.remove('show'), dur * 1000);
  }

  toast(msg: string): void {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.classList.remove('show'), 2200);
  }

  turnPulse(turn: number): void {
    this.banner('Villain phase', `TURN ${turn}`, '#2fe0ff', 0.9);
  }

  powerPing(): void { this.bump('atk-value'); }
  vpPulse(): void {
    if (!document.body.classList.contains('versus')) { this.bump('vp-value'); return; }
    const row = document.querySelector<HTMLElement>('#scoreboard [data-seat="0"]');
    if (!row) return;
    row.classList.remove('bump');
    void row.offsetWidth;
    row.classList.add('bump');
  }
  discardPulse(): void { this.bump('discard-value'); }

  discardScreenPos(): { x: number; y: number } {
    const r = $('btn-discard').getBoundingClientRect();
    return { x: r.left + 16, y: r.top + r.height / 2 };
  }

  setDanger(on: boolean): void { $('vignette').classList.toggle('on', on); }

  /** Red "Evil wins soon" strip under the top HUD; level 2 (one step away) pulses harder. */
  setEvilAlert(w: { level: 1 | 2; text: string } | null): void {
    const el = $('evil-alert');
    el.hidden = !w;
    document.body.classList.toggle('evil-alert', !!w);
    if (!w) return;
    el.classList.toggle('critical', w.level === 2);
    $('evil-alert-title').textContent = w.level === 2 ? 'Evil wins next!' : 'Evil wins soon';
    $('evil-alert-text').textContent = w.text;
  }

  promptOpen(): boolean { return !$('modal-prompt').hidden; }

  closePrompt(): void {
    $('modal-prompt').hidden = true;
    this.currentPrompt = null;
  }

  showPrompt(p: Prompt, _toInspectable: (d: CardDef) => Inspectable, zoneOf: (uid: number) => string | null = () => null): void {
    if (this.currentPrompt === p && this.promptOpen()) return;
    this.currentPrompt = p;
    $('prompt-title').textContent = p.title;
    $('prompt-detail').textContent = p.detail;
    const grid = $('prompt-cards');
    grid.innerHTML = '';
    for (const o of p.options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', o.def.name);
      const zone = zoneOf(o.uid);
      if (zone) b.setAttribute('aria-label', `${o.def.name} — ${zone}`);
      b.innerHTML = `<img alt="" src="${cardImageURL(o.def)}" />${zone ? `<span class="zone zone-${zone.toLowerCase().replace(/[^a-z]+/g, '-')}">${zone}</span>` : ''}`;
      b.addEventListener('click', () => { this.cb.uiSound(); this.cb.onPrompt(o.uid); });
      grid.appendChild(b);
    }
    const ch = $('prompt-choices');
    ch.innerHTML = '';
    for (const c of p.choices ?? []) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'act primary';
      b.textContent = c.label;
      b.addEventListener('click', () => { this.cb.uiSound(); this.cb.onChoice(c.id); });
      ch.appendChild(b);
    }
    grid.hidden = p.options.length === 0;
    $('prompt-skip').hidden = !p.optional;
    $('modal-prompt').hidden = false;
  }

  inspect(item: Inspectable, action: { label: string; target: unknown } | null, note = ''): void {
    const d = item.def;
    $<HTMLImageElement>('inspect-img').src = cardImageURL(d);
    $('inspect-title').textContent = d.name;
    $('inspect-sub').textContent = subtitle(d);
    const body = d.kind === 'scheme' ? `Setup: ${plainText(d.setupText)} ${plainText(d.text)} ${plainText(d.evilText)}` : plainText(d.text);
    $('inspect-text').textContent = [body, note].filter(Boolean).join(' — ');
    const a = $('inspect-action');
    a.hidden = !action;
    if (action) { a.textContent = action.label; this.inspectTarget = action.target; }
    this.preview(null);
    this.open('modal-inspect');
  }

  info(title: string, text: string): void {
    $('list-title').textContent = title;
    $('list-body').innerHTML = `<p>${text}</p>`;
    this.open('modal-list');
  }

  /**
   * Card list modal. `opts.tabs` adds a pile switcher, `opts.summary` a line of counts,
   * and `opts.sections` groups the cards under headings (e.g. who holds them).
   */
  list(title: string, items: Inspectable[], opts: {
    tabs?: { id: string; label: string; active: boolean }[]; onTab?: (id: string) => void;
    summary?: string; sections?: { heading: string; items: Inspectable[] }[]; empty?: string;
  } = {}): void {
    $('list-title').textContent = title;
    const body = $('list-body');
    body.innerHTML = '';
    if (opts.tabs) {
      const bar = document.createElement('div');
      bar.className = 'pile-tabs';
      bar.setAttribute('role', 'tablist');
      for (const t of opts.tabs) {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', String(t.active));
        b.className = t.active ? 'on' : '';
        b.textContent = t.label;
        b.addEventListener('click', () => { if (!t.active) { this.cb.uiSound(); opts.onTab?.(t.id); } });
        bar.appendChild(b);
      }
      body.appendChild(bar);
    }
    if (opts.summary) {
      const p = document.createElement('p');
      p.className = 'pile-summary';
      p.textContent = opts.summary;
      body.appendChild(p);
    }
    const sections = opts.sections ?? [{ heading: '', items }];
    const scroll = document.createElement('div');
    scroll.className = 'pile-scroll';
    if (!sections.some((sec) => sec.items.length)) {
      const p = document.createElement('p');
      p.textContent = opts.empty ?? 'Empty.';
      scroll.appendChild(p);
    }
    for (const sec of sections) {
      if (!sec.items.length) continue;
      if (sec.heading) {
        const h = document.createElement('h3');
        h.className = 'pile-heading';
        h.textContent = sec.heading;
        scroll.appendChild(h);
      }
      const grid = document.createElement('div');
      grid.className = 'card-grid';
      const counts = new Map<string, { def: CardDef; n: number }>();
      for (const it of sec.items) {
        const e = counts.get(it.def.id);
        if (e) e.n += 1; else counts.set(it.def.id, { def: it.def, n: 1 });
      }
      for (const { def, n } of counts.values()) {
        const b = document.createElement('button');
        b.type = 'button';
        b.innerHTML = `<img alt="${def.name}" src="${cardImageURL(def)}" />${n > 1 ? `<span class="tag">×${n}</span>` : ''}`;
        b.addEventListener('click', () => this.inspect({ def }, null));
        grid.appendChild(b);
      }
      scroll.appendChild(grid);
    }
    body.appendChild(scroll);
    this.open('modal-list');
  }

  preview(def: CardDef | null): void {
    const p = $('preview');
    if (!def) { p.classList.remove('show'); return; }
    const img = p.querySelector('img')!;
    const src = cardImageURL(def);
    if (img.getAttribute('src') !== src) img.src = src;
    p.classList.add('show');
  }

  togglePause(force?: boolean): void {
    const m = $('modal-pause');
    const next: boolean = force ?? !!m.hidden;
    m.hidden = !next;
    this.cb.onPause(next);
  }
}
