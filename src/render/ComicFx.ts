/**
 * Screen-space comic effects for cards that live in the HUD overlay (hand and played row):
 * superpower starbursts and KO paper scraps. Pure DOM + CSS transforms/opacity, pooled-free but
 * bounded (each burst removes itself), and reduced-motion aware.
 */
export class ComicFx {
  private readonly root: HTMLElement;
  private live = 0;
  reducedMotion = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'comic-fx';
    this.root.setAttribute('aria-hidden', 'true');
    parent.appendChild(this.root);
  }

  /** Superpower: a jagged starburst in the class colour with the class glyph, plus speed lines. */
  power(x: number, y: number, color: string, glyph: string): void {
    if (this.live > 24) return;
    const el = this.spawn('cfx-power', x, y, 900);
    el.style.setProperty('--c', color);
    el.innerHTML = `<svg viewBox="-50 -50 100 100"><polygon points="${star(14, 46, 30)}"/></svg><b>${glyph}</b>${this.reducedMotion ? '' : '<i></i><i></i><i></i><i></i><i></i><i></i>'}`;
  }

  /** KO: the card rips into scraps that tumble away. */
  scraps(x: number, y: number, color: string): void {
    if (this.live > 24) return;
    const el = this.spawn('cfx-scraps', x, y, 1000);
    el.style.setProperty('--c', color);
    const n = this.reducedMotion ? 0 : 9;
    let html = '<em>KO!</em>';
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const d = 50 + Math.random() * 60;
      html += `<s style="--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d - 30).toFixed(0)}px;--r:${(Math.random() * 540 - 270).toFixed(0)}deg"></s>`;
    }
    el.innerHTML = html;
  }

  clear(): void { this.root.textContent = ''; this.live = 0; }

  private spawn(cls: string, x: number, y: number, ms: number): HTMLElement {
    const el = document.createElement('div');
    el.className = `cfx ${cls}${this.reducedMotion ? ' still' : ''}`;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.root.appendChild(el);
    this.live += 1;
    window.setTimeout(() => { el.remove(); this.live = Math.max(0, this.live - 1); }, ms);
    return el;
  }
}

function star(points: number, outer: number, inner: number): string {
  const out: string[] = [];
  for (let i = 0; i < points * 2; i += 1) {
    const r = i % 2 ? inner : outer;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    out.push(`${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`);
  }
  return out.join(' ');
}
