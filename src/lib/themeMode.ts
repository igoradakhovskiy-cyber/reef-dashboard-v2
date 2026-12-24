import { Spring, project, reducedMotion, rubberband } from './spring'

/* Light or dark. The browser remembers the choice; a short script in index.html paints the first frame, so the page
   never flashes. Here: the change itself and the switch. Same code as theme.js of the finance dashboard. */
export type Theme = 'light' | 'dark'
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const themeNow = (): Theme => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
const THEME_BAR = { light: '#f1f2f4', dark: '#0b0b0d' };
const themeListeners = new Set<(t: Theme) => void>();
function paintTheme(t: Theme) {
  const root = document.documentElement;
  if (root.dataset.theme === t) return;
  root.toggleAttribute('data-flip', true);
  root.dataset.theme = t;
  const m = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]'); if (m) m.content = THEME_BAR[t];
  themeListeners.forEach((fn) => fn(t));
  void root.offsetWidth; // новые цвета посчитаны без переходов — дальше переходы снова работают
  root.removeAttribute('data-flip');
}
let turning: ViewTransition | null = null, themeWanted = themeNow(); // куда уже попросили: сама смена случается кадром позже
function turnTheme(t: Theme, from: HTMLElement) {
  if (themeWanted === t) return;
  themeWanted = t;
  try { localStorage.setItem('theme', t); } catch { /* браузер без хранилища */ }
  const root = document.documentElement;
  if (turning) turning.skipTransition();
  if (!document.startViewTransition || document.hidden) { paintTheme(t); return; }
  const b = from.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
  root.style.setProperty('--tt-x', x + 'px'); root.style.setProperty('--tt-y', y + 'px');
  root.style.setProperty('--tt-far', 2 * Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 'px');
  root.dataset.turning = reducedMotion() ? 'fade' : t;
  from.style.setProperty('view-transition-name', 'theme-toggle');
  const vt = turning = document.startViewTransition(() => paintTheme(t));
  const done = () => { if (turning !== vt) return; turning = null; delete root.dataset.turning; from.style.removeProperty('view-transition-name'); };
  vt.ready.catch(() => {}); vt.finished.then(done, done);
}

let ttSeq = 0;
/* Один переключатель. Бегунок едет на пружине, его можно тянуть. Луна на полпути становится затмением, затмение — солнцем. */
export function mountThemeToggle(btn: HTMLButtonElement) {
  const id = 'tt' + (++ttSeq), rays = [0, 45, 90, 135, 180, 225, 270, 315];
  const lines = (a: number, b: number) => rays.map((r) => `<line x1="0" y1="${-a}" x2="0" y2="${-b}" transform="rotate(${r})"/>`).join('');
  btn.type = 'button'; btn.classList.add('tt');
  btn.setAttribute('role', 'switch'); btn.setAttribute('aria-label', 'Тёмная тема');
  btn.innerHTML = `<span class="tt-night"></span><span class="tt-day"></span><span class="tt-rim"></span><span class="tt-rim tt-rim-day"></span>
<svg class="tt-i tt-sun" viewBox="-12 -12 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle r="4.4"/>${lines(8.4, 10.6)}</svg>
<svg class="tt-i tt-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.6 8.6 0 0 1 9.8 3.5a8.6 8.6 0 1 0 10.7 10.7z"/></svg>
<span class="tt-thumb"><span class="tt-lens"></span><span class="tt-lens tt-lens-day"></span>
<svg viewBox="-13 -13 26 26" aria-hidden="true"><defs>
<radialGradient id="${id}g"><stop offset=".42" stop-color="#ffc983" stop-opacity=".75"/><stop offset="1" stop-color="#ffb765" stop-opacity="0"/></radialGradient>
<radialGradient id="${id}s"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#ffe9c9" stop-opacity=".85"/><stop offset="1" stop-color="#ffc983" stop-opacity="0"/></radialGradient>
<mask id="${id}m" maskUnits="userSpaceOnUse" x="-13" y="-13" width="26" height="26"><rect x="-13" y="-13" width="26" height="26" fill="#fff"/><circle data-p="cut" fill="#000"/></mask></defs>
<circle data-p="glow" r="13" fill="url(#${id}g)"/><circle data-p="lit" r="7" mask="url(#${id}m)"/>
<circle data-p="disc"/><g data-p="rays" stroke="#38312c" stroke-width="1.9" stroke-linecap="round">${lines(7.6, 9.6)}</g>
<circle data-p="spark" cx="4.7" cy="-4.7" r="3.6" fill="url(#${id}s)"/></svg></span>`;
  const part: Record<string, SVGElement> = {}; btn.querySelectorAll<SVGElement>('[data-p]').forEach((n) => { part[n.dataset.p!] = n; });
  const ease = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const put = (n: SVGElement, o: Record<string, string | number>) => { for (const [k, v] of Object.entries(o)) n.setAttribute(k, typeof v === 'number' ? v.toFixed(3) : v); };

  let goal = themeNow();
  const x = new Spring(goal === 'dark' ? 1 : 0, (v) => {
    const night = ease(0.62, 1, v), day = 1 - ease(0, 0.38, v), ecl = 1 - Math.max(night, day);
    btn.style.setProperty('--x', v.toFixed(4)); btn.style.setProperty('--n', ease(0.12, 0.42, v).toFixed(4));
    put(part.cut, { cx: 3.5 * night, cy: -2.9 * night, r: 6.2 - 0.3 * night });
    put(part.lit, { fill: `color-mix(in srgb, #fdf9f4 ${(night * 100).toFixed(1)}%, #ffd6a0)`, opacity: 1 - ease(0, 0.6, day) });
    put(part.disc, { r: 6.2 - 1.7 * day, fill: `color-mix(in srgb, #38312c ${(day * 100).toFixed(1)}%, #0b0908)`, opacity: 1 - ease(0, 0.7, night) });
    put(part.rays, { opacity: ease(0.35, 1, day), transform: `rotate(${(1 - day) * -40}) scale(${0.72 + 0.28 * day})` });
    put(part.glow, { opacity: 0.9 * ecl }); put(part.spark, { opacity: ease(0.75, 1, ecl) });
    // темнеет сразу, а светлеет, когда затмение прошло середину
    if (themeWanted !== goal && (goal === 'dark' ? v > 0.06 : v < 0.52)) turnTheme(goal, btn);
  }, 0.002);
  const show = () => btn.setAttribute('aria-checked', String(goal === 'dark'));
  const go = (t: Theme, velocity?: number) => {
    goal = t; show(); const to = t === 'dark' ? 1 : 0;
    if (reducedMotion()) { x.set(to); turnTheme(t, btn); return; }
    x.to(to, { response: 0.95, damping: 1, velocity });
    if (x.value === to) turnTheme(t, btn);
  };
  x.set(x.value); show();

  let held: { id: number; at: number; x: number } | null = null, moved = false, trail: { t: number; x: number }[] = [];
  btn.addEventListener('pointerdown', (e) => { if (e.button !== 0 || held) return; moved = false; held = { id: e.pointerId, at: e.clientX, x: x.value }; trail = [{ t: performance.now(), x: e.clientX }]; });
  btn.addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return;
    const dx = e.clientX - held.at, span = btn.offsetWidth * 36 / 78;
    if (!moved) { if (Math.abs(dx) < 4) return; moved = true; btn.setPointerCapture(e.pointerId); held.at = e.clientX; held.x = x.value; goal = themeWanted; return; }
    let v = held.x + dx / span;
    if (v < 0) v = -rubberband(-v, 0.3); else if (v > 1) v = 1 + rubberband(v - 1, 0.3);
    trail.push({ t: performance.now(), x: e.clientX }); if (trail.length > 8) trail.shift();
    x.set(v);
  });
  const drop = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.id) return; held = null;
    if (!moved) return;
    const now = performance.now(), r = trail.filter((s) => now - s.t < 90), a = r[0], b = r[r.length - 1], span = btn.offsetWidth * 36 / 78;
    const v = a && b && b.t > a.t ? (b.x - a.x) / (b.t - a.t) * 1000 / span : 0;
    go(x.value + project(v, 0.99) > 0.5 ? 'dark' : 'light', v);
    setTimeout(() => { moved = false; }, 0);
  };
  btn.addEventListener('pointerup', drop); btn.addEventListener('pointercancel', drop);
  btn.addEventListener('click', () => { if (!moved) go(goal === 'dark' ? 'light' : 'dark'); });
  const follow = (t: Theme) => { if (goal !== t) { goal = t; show(); x.set(t === 'dark' ? 1 : 0); } };
  themeListeners.add(follow);
  return () => { x.stop(); themeListeners.delete(follow); };
}
/* тему сменили не здесь: в системе или в соседней вкладке */
function followTheme(t: Theme) { themeWanted = t; paintTheme(t); }
addEventListener('storage', (e) => { if (e.key === 'theme' && (e.newValue === 'dark' || e.newValue === 'light')) followTheme(e.newValue); });
