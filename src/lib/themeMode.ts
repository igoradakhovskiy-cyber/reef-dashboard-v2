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
  const vt = turning = document.startViewTransition(() => paintTheme(themeWanted)); // пока ждали кадра, могли передумать
  const done = () => { if (turning !== vt) return; turning = null; delete root.dataset.turning; from.style.removeProperty('view-transition-name'); };
  vt.ready.catch(() => {}); vt.finished.then(done, done);
}

let ttSeq = 0;
/* Контур месяца: круг r, от которого откушен круг cut, сдвинутый на d вправо вверх. Чем ближе круги, тем дальше
   рога огибают диск; когда они сомкнулись, остаётся кольцо — затмение. */
function lunePath(r: number, cut: number, d: number) {
  const n = (v: number) => v.toFixed(2), ring = (q: number) => `M${n(-q)} 0A${n(q)} ${n(q)} 0 1 1 ${n(q)} 0A${n(q)} ${n(q)} 0 1 1 ${n(-q)} 0Z`;
  const u = Math.SQRT1_2;
  if (d <= r - cut + 0.001) { const c = d * u; return ring(r) + `M${n(c - cut)} ${n(-c)}a${n(cut)} ${n(cut)} 0 1 0 ${n(2 * cut)} 0a${n(cut)} ${n(cut)} 0 1 0 ${n(-2 * cut)} 0Z`; }
  const a = (d * d + r * r - cut * cut) / (2 * d), h = Math.sqrt(Math.max(0, r * r - a * a));
  const p = (k: number) => `${n((a + k * h) * u)} ${n((-a + k * h) * u)}`;
  return `M${p(1)}A${n(r)} ${n(r)} 0 1 1 ${p(-1)}A${n(cut)} ${n(cut)} 0 ${a > d ? 1 : 0} 0 ${p(1)}Z`;
}
/* Один переключатель. Бегунок едет на пружине, его можно тянуть. */
export function mountThemeToggle(btn: HTMLButtonElement) {
  const id = 'tt' + (++ttSeq);
  btn.type = 'button'; btn.classList.add('tt');
  btn.setAttribute('role', 'switch'); btn.setAttribute('aria-label', 'Тёмная тема');
  const LINE = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
  const RAYS = [0, 45, 90, 135, 180, 225, 270, 315].map((r) => `<path d="M0-7.5v-2" transform="rotate(${r})"/>`).join('');
  btn.innerHTML = `<span class="tt-c tt-sun"><svg viewBox="-12 -12 24 24" ${LINE} aria-hidden="true"><circle r="4"/>${RAYS}</svg></span>
<span class="tt-c tt-moon"><svg viewBox="-12 -12 24 24" ${LINE} aria-hidden="true"><path d="${lunePath(8.6, 8.6, 8.18)}"/></svg></span>
<span class="tt-thumb"><svg viewBox="-12 -12 24 24" ${LINE} aria-hidden="true"><defs>
<radialGradient id="${id}g"><stop offset=".36" stop-color="#ffbe73" stop-opacity=".7"/><stop offset="1" stop-color="#ffbe73" stop-opacity="0"/></radialGradient>
<radialGradient id="${id}s"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#ffe9c9" stop-opacity=".8"/><stop offset="1" stop-color="#ffbe73" stop-opacity="0"/></radialGradient></defs>
<circle data-p="glow" r="19" fill="url(#${id}g)" stroke="none"/><circle data-p="disc" r="7.6" fill="#0b0b0d" stroke="none"/>
<path data-p="lune" fill="currentColor" fill-rule="evenodd"/><g data-p="rays">${RAYS}</g>
<circle data-p="spark" cx="5" cy="-5" r="5" fill="url(#${id}s)" stroke="none"/></svg></span>`;
  const part: Record<string, SVGElement> = {}; btn.querySelectorAll<SVGElement>('[data-p]').forEach((n) => { part[n.dataset.p!] = n; });
  const cells = btn.querySelectorAll<HTMLElement>('.tt-c'), travel = () => cells[1].offsetLeft - cells[0].offsetLeft;
  const ease = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const put = (n: SVGElement, o: Record<string, string | number>) => { for (const [k, v] of Object.entries(o)) n.setAttribute(k, typeof v === 'number' ? v.toFixed(3) : v); };

  let goal = themeNow();
  const x = new Spring(goal === 'dark' ? 1 : 0, (v) => {
    const night = ease(0.6, 1, v), day = 1 - ease(0, 0.4, v), ecl = 1 - Math.max(night, day);
    btn.style.setProperty('--x', v.toFixed(4)); btn.style.setProperty('--n', (ease(0.12, 0.42, v) * 100).toFixed(1) + '%');
    const r = 7.6 + night - 3.6 * day;
    put(part.lune, { d: lunePath(r, r - 0.9 * ecl, 8.18 * night), 'fill-opacity': ecl, stroke: `color-mix(in srgb, #ffd9a6 ${(ecl * 100).toFixed(1)}%, currentColor)`, 'stroke-width': 1.8 - 0.7 * ecl, transform: `rotate(${-24 * night * (1 - night) * 4})` });
    put(part.lune, { fill: `color-mix(in srgb, #ffd9a6 ${(ecl * 100).toFixed(1)}%, currentColor)` });
    put(part.disc, { r: r, opacity: ecl }); put(part.glow, { opacity: ecl }); put(part.spark, { opacity: ease(0.7, 1, ecl) });
    put(part.rays, { opacity: ease(0.25, 0.9, day), transform: `rotate(${-45 * (1 - day)}) scale(${0.6 + 0.4 * day})` });
    // темнеет сразу, а светлеет, когда бегунок прошёл середину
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

  const life = new AbortController(); // снятая кнопка отпускает всё, что слушала
  const on = <K extends keyof HTMLElementEventMap>(type: K, fn: (e: HTMLElementEventMap[K]) => void) => btn.addEventListener(type, fn, { signal: life.signal });
  let held: { id: number; at: number; x: number } | null = null, moved = false, trail: { t: number; x: number }[] = [];
  on('pointerdown', (e) => { if (e.button !== 0 || held) return; moved = false; held = { id: e.pointerId, at: e.clientX, x: x.value }; trail = [{ t: performance.now(), x: e.clientX }]; });
  on('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return;
    const dx = e.clientX - held.at, span = travel();
    if (!moved) { if (Math.abs(dx) < 4) return; moved = true; btn.setPointerCapture(e.pointerId); held.at = e.clientX; held.x = x.value; goal = themeWanted; return; }
    let v = held.x + dx / span;
    if (v < 0) v = -rubberband(-v, 0.06); else if (v > 1) v = 1 + rubberband(v - 1, 0.06);
    trail.push({ t: performance.now(), x: e.clientX }); if (trail.length > 8) trail.shift();
    x.set(v);
  });
  const drop = (e: PointerEvent) => {
    if (!held || e.pointerId !== held.id) return; held = null;
    if (!moved) return;
    const now = performance.now(), r = trail.filter((s) => now - s.t < 90), a = r[0], b = r[r.length - 1], span = travel();
    const v = a && b && b.t > a.t ? (b.x - a.x) / (b.t - a.t) * 1000 / span : 0;
    go(x.value + project(v, 0.99) > 0.5 ? 'dark' : 'light', v);
    setTimeout(() => { moved = false; }, 0);
  };
  on('pointerup', drop); on('pointercancel', drop);
  on('click', () => { if (!moved) go(goal === 'dark' ? 'light' : 'dark'); });
  const follow = (t: Theme) => { if (goal !== t) { goal = t; show(); x.set(t === 'dark' ? 1 : 0); } };
  themeListeners.add(follow);
  return () => { life.abort(); x.stop(); themeListeners.delete(follow); };
}
/* тему сменили не здесь: в системе или в соседней вкладке */
function followTheme(t: Theme) { themeWanted = t; paintTheme(t); }
addEventListener('storage', (e) => { if (e.key === 'theme' && (e.newValue === 'dark' || e.newValue === 'light')) followTheme(e.newValue); });
