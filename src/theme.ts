// Colours of the v3 look, taken from the personal finance dashboard: a light SaaS
// frame, white cards with a hairline edge, near-black Inter figures. Recharts and
// inline styles need literal strings, so these mirror the @theme block in
// index.css. Labels, hints and stage names are NOT here: they come from
// src/config.ts, shared with v2, so both pages describe the numbers in the same words.

export const C = {
  desk: '#f1f2f4', // page behind the app frame
  fog: '#ffffff', // app body
  card: '#ffffff',
  soft: '#f5f5f6', // tiles inside cards, idle segments, hover
  soft2: '#ececef', // tracks, pressed states
  hair: '#ececef', // hairlines inside cards
  hair2: '#e2e2e6', // input and button edges
  graphite: '#18181b', // primary buttons, active segments
  coal: '#18181b', // numbers and primary text
  ink2: '#3f3f46',
  stone: '#71717a', // secondary text
  pebble: '#a1a1aa', // tertiary text, dashes, axis labels
  // meaning colours, exactly the finance page's
  spend: '#f47230', // money out — the finance «расход» orange
  leads: '#257de0', // incoming leads — the finance «приход» blue
  qual: '#6a4ce2', // the qualified lead, the thing the campaign is bought for — violet
  free: '#00b894',
  amber: '#f2a600',
  pink: '#ee7fac',
  green: '#008a17',
  red: '#ec4647',
  slate: '#8b93a1',
  // v2 names kept so shared code reads the same
  signal: '#6a4ce2',
  signalDeep: '#5b3fd0',
  olive: '#257de0',
  clay: '#f47230',
  ember: '#dc3c3d', // over target, losses
  moss: '#0aac23', // in target
  warn: '#fbb315',
}

/**
 * Metric colours. Money is the finance orange, results are blue (leads) and
 * violet (quals); prices and rates stay ink: they are judged against a target,
 * and the green / red pill next to them carries that verdict.
 */
export const M = {
  spend: { c: C.spend, ink: C.coal, soft: '#fef0e8' },
  leads: { c: C.leads, ink: C.coal, soft: '#eaf2fd' },
  cpl: { c: C.coal, ink: C.coal, soft: C.soft },
  qual: { c: C.qual, ink: '#5b3fd0', soft: '#f0edfd' },
  cpql: { c: C.coal, ink: C.coal, soft: C.soft },
  rate: { c: C.free, ink: C.coal, soft: '#e6f8f3' },
  ctr: { c: C.coal, ink: C.coal, soft: C.soft },
  clicks: { c: '#a1a1aa', ink: C.stone, soft: C.soft },
  impressions: { c: '#d4d4d8', ink: C.stone, soft: C.soft },
}

/** Good / bad as quiet tinted pills — the finance .pill.good / .pill.bad. */
export const STATUS = {
  good: { bg: '#e9f8ec', fg: '#11823b' },
  bad: { bg: '#fdecec', fg: '#c42b2c' },
  warn: { bg: '#fff6e0', fg: '#9a6206' },
  info: { bg: '#eaf2fd', fg: '#1d62b5' },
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

export const WA_COLOR = '#0aac23'

export const PLATFORM_COLOR: Record<string, string> = {
  facebook: C.leads,
  instagram: C.pink,
  audience_network: C.amber,
  messenger: C.free,
  threads: C.ink2,
  unknown: C.pebble,
}

/** Categorical palette for hexagons and mixes (finance PAL, light). */
export const PAL = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
export const OTHER = '#b4b4bc'

/**
 * Deal stages deepen from a light violet at the qual to a deep violet near the
 * money: the qual's colour, carried down the funnel.
 */
export function stageTone(depth: number, total: number) {
  const t = total > 1 ? depth / (total - 1) : 0
  const from = [176, 160, 244]
  const to = [60, 34, 150]
  const ch = from.map((c, i) => Math.round(c + (to[i] - c) * t))
  return `rgb(${ch[0]}, ${ch[1]}, ${ch[2]})`
}

function rgbOf(color: string): [number, number, number] {
  const m = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)/)
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])]
  if (color.startsWith('#') && color.length >= 7)
    return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as [number, number, number]
  return [0, 0, 0]
}

/** White or ink, whichever reads on top of `color` (hex or rgb()). */
export function inkOn(color: string) {
  const [r, g, b] = rgbOf(color)
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return lum > 0.62 ? C.coal : '#fff'
}

/** `color` at alpha `a`, for soft tinted backgrounds. */
export function tint(color: string, a: number) {
  const [r, g, b] = rgbOf(color)
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

/**
 * Current-status colours (a CRM that keeps only each lead's current status):
 * the pipeline walks from the lead blue to the qual violet, so the won deal at
 * its end is the violet one; lost is the finance red, and the stalled ones are
 * distinct zinc greys so two neighbouring legend squares never read as one.
 */
const SIDE_TONES = ['#d4d4d8', '#a1a1aa', '#71717a']
export function statusTone(r: { won: boolean; lost: boolean }, i: number, n: number, side: boolean) {
  if (r.won) return C.qual
  if (r.lost) return C.ember
  if (side) return SIDE_TONES[i % SIDE_TONES.length]
  return mix(C.leads, C.qual, n > 1 ? i / (n - 1) : 0)
}

/** `a` mixed toward `b` by t (0 = a, 1 = b), as hex — the finance hexagon gradient. */
export function mix(a: string, b: string, t: number) {
  const x = rgbOf(a)
  const y = rgbOf(b)
  return '#' + x.map((v, i) => Math.round(v * (1 - t) + y[i] * t).toString(16).padStart(2, '0')).join('')
}
