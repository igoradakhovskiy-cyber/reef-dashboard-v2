// Colours of the v3 look, taken from the personal finance dashboard: a light SaaS
// frame, white cards with a hairline edge, near-black Inter figures. Recharts and
// inline styles need literal strings, so these mirror the @theme block in
// index.css: every colour is a light / dark pair. Labels, hints and stage names are NOT here: they come from
// src/config.ts, shared with v2, so both pages describe the numbers in the same words.

type RGB = [number, number, number]
const PAIRS = new Map<string, [string, string]>()

/**
 * One colour for both themes: all of `light` or all of `dark`, by --lit (index.css).
 * The theme changes without a single re-render, and the helpers below still know
 * both ends of every pair.
 */
export function pair(light: string, dark: string) {
  const css = `color-mix(in srgb, ${light} var(--lit), ${dark})`
  PAIRS.set(css, [light, dark])
  return css
}
const sides = (color: string) => PAIRS.get(color) || [color, color]
const INK = '#18181b'

export const C = {
  desk: pair('#f1f2f4', '#0b0b0d'), // page behind the app frame
  fog: pair('#ffffff', '#131315'), // app body
  card: pair('#ffffff', '#18181b'),
  soft: pair('#f5f5f6', '#202024'), // tiles inside cards, idle segments, hover
  soft2: pair('#ececef', '#2a2a2f'), // tracks, pressed states
  hair: pair('#ececef', '#26262b'), // hairlines inside cards
  hair2: pair('#e2e2e6', '#303036'), // input and button edges
  graphite: pair('#18181b', '#f4f4f5'), // primary buttons, active segments
  coal: pair('#18181b', '#f4f4f5'), // numbers and primary text
  ink2: pair('#3f3f46', '#d4d4d8'),
  stone: pair('#71717a', '#a1a1aa'), // secondary text
  pebble: pair('#8a8a94', '#85858f'), // tertiary text, dashes, info marks
  // meaning colours, exactly the finance page's
  spend: pair('#f47230', '#e76624'), // money out — the finance «расход» orange
  leads: pair('#257de0', '#338ced'), // incoming leads — the finance «приход» blue
  qual: pair('#6a4ce2', '#9887ef'), // the qualified lead, the thing the campaign is bought for — violet
  free: pair('#00b894', '#00a888'),
  amber: pair('#f2a600', '#d28e05'),
  pink: pair('#ee7fac', '#e24d8b'),
  green: pair('#008a17', '#0aac23'),
  red: pair('#ec4647', '#eb6263'),
  slate: pair('#8b93a1', '#7d8594'),
  // v2 names kept so shared code reads the same
  signal: pair('#6a4ce2', '#9887ef'),
  signalDeep: pair('#5b3fd0', '#b3a6f6'),
  olive: pair('#257de0', '#338ced'),
  clay: pair('#f47230', '#e76624'),
  ember: pair('#dc3c3d', '#eb6263'), // over target, losses
  moss: pair('#0aac23', '#0aac23'), // in target
  warn: pair('#fbb315', '#fbb315'),
}

/**
 * Metric colours. Money is the finance orange, results are blue (leads) and
 * violet (quals); prices and rates stay ink: they are judged against a target,
 * and the green / red pill next to them carries that verdict.
 */
export const M = {
  spend: { c: C.spend, ink: C.coal, soft: pair('#fef0e8', '#37241c') },
  leads: { c: C.leads, ink: C.coal, soft: pair('#eaf2fd', '#1c2a3a') },
  cpl: { c: C.coal, ink: C.coal, soft: C.soft },
  qual: { c: C.qual, ink: pair('#5b3fd0', '#b3a6f6'), soft: pair('#f0edfd', '#2b2940') },
  cpql: { c: C.coal, ink: C.coal, soft: C.soft },
  rate: { c: C.free, ink: C.coal, soft: pair('#e6f8f3', '#162d2a') },
  ctr: { c: C.coal, ink: C.coal, soft: C.soft },
  clicks: { c: pair('#a1a1aa', '#71717a'), ink: C.stone, soft: C.soft },
  impressions: { c: pair('#d4d4d8', '#46464d'), ink: C.stone, soft: C.soft },
}

/** The selected column of the comparison table, over whatever is under it. */
export const SHADE = pair('rgba(24, 24, 27, 0.035)', 'rgba(255, 255, 255, 0.045)')
/** The banner about a broken source. */
export const ALARM = { line: pair('#f3c4c4', '#5a2f32'), bg: pair('#fffafa', '#21191b') }

/** Good / bad as quiet tinted pills — the finance .pill.good / .pill.bad. */
export const STATUS = {
  good: { bg: pair('#e9f8ec', '#162d1c'), fg: pair('#11823b', '#3fcf63') },
  bad: { bg: pair('#fdecec', '#352225'), fg: pair('#c42b2c', '#f07b7c') },
  warn: { bg: pair('#fff6e0', '#352c1a'), fg: pair('#9a6206', '#f5c04a') },
  info: { bg: pair('#eaf2fd', '#1c2a3a'), fg: pair('#1d62b5', '#7cb5f5') },
}

/**
 * EN / DE / RU streams. Categorical colours from the finance palette, chosen
 * away from blue / orange / violet so a stream is never mistaken for a metric.
 */
export const LANG_COLOR: Record<string, string> = {
  en: C.free,
  de: C.amber,
  ru: C.pink,
}
export const langColor = (lang: string) => LANG_COLOR[lang] || C.slate

export const WA_COLOR = C.moss

export const PLATFORM_COLOR: Record<string, string> = {
  facebook: C.leads,
  instagram: C.pink,
  audience_network: C.amber,
  messenger: C.free,
  threads: C.ink2,
  unknown: C.pebble,
}

/** Categorical palette for hexagons and mixes (finance PAL). */
export const PAL = [C.leads, C.spend, C.free, C.amber, C.pink, C.green, C.qual, C.red]
export const OTHER = pair('#b4b4bc', '#5c5c64')

/**
 * Deal stages deepen from a light violet at the qual to a deep violet near the
 * money: the qual's colour, carried down the funnel. On dark it runs the other
 * way, from a dim violet to a bright one, so the money end still stands out most.
 */
export function stageTone(depth: number, total: number) {
  const t = total > 1 ? depth / (total - 1) : 0
  return pair(blend([176, 160, 244], [60, 34, 150], t), blend([82, 70, 152], [190, 176, 255], t))
}

/**
 * Current-status colours (a CRM that keeps only each lead's current status):
 * the pipeline walks from the lead blue to the qual violet, so the won deal at
 * its end is the violet one; lost is the finance red, and the stalled ones are
 * distinct zinc greys so two neighbouring legend squares never read as one.
 */
const SIDE_TONES = [pair('#d4d4d8', '#4a4a51'), pair('#a1a1aa', '#7a7a84'), pair('#71717a', '#b4b4bc')]
export function statusTone(r: { won: boolean; lost: boolean }, i: number, n: number, side: boolean) {
  if (r.won) return C.qual
  if (r.lost) return C.ember
  if (side) return SIDE_TONES[i % SIDE_TONES.length]
  return mix(C.leads, C.qual, n > 1 ? i / (n - 1) : 0)
}

function rgbOf(color: string): RGB {
  const m = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)/)
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])]
  if (color.startsWith('#') && color.length >= 7)
    return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as RGB
  return [0, 0, 0]
}

function blend(a: RGB, b: RGB, t: number) {
  return '#' + a.map((v, i) => Math.round(v * (1 - t) + b[i] * t).toString(16).padStart(2, '0')).join('')
}

/** White or ink, whichever reads on top of `color`, in each theme on its own. */
export function inkOn(color: string) {
  const [light, dark] = sides(color).map((side, i) => {
    const [r, g, b] = rgbOf(side)
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > (i ? 0.5 : 0.62) ? INK : '#ffffff'
  })
  return pair(light, dark)
}

/** An icon on a coloured tile: white, except on the ink tile, which itself turns white on dark. */
export function iconOn(color: string) {
  const [light, dark] = sides(color).map((side) => (Math.min(...rgbOf(side)) > 200 ? INK : '#ffffff'))
  return pair(light, dark)
}

/** `color` at alpha `a`, for soft tinted backgrounds. */
export function tint(color: string, a: number) {
  const [light, dark] = sides(color).map((side) => `rgba(${rgbOf(side).join(', ')}, ${a})`)
  return pair(light, dark)
}

/** `a` mixed toward `b` by t (0 = a, 1 = b) — the finance hexagon gradient. */
export function mix(a: string, b: string, t: number) {
  const [x, y] = [sides(a), sides(b)]
  return pair(blend(rgbOf(x[0]), rgbOf(y[0]), t), blend(rgbOf(x[1]), rgbOf(y[1]), t))
}
