// Colours for the redesign. Recharts and inline styles need literal strings, so
// these mirror src/v2/v2.css @theme. Labels, hints and stage names are NOT here:
// they come from src/config.ts, shared with the original dashboard, so both pages
// always describe the numbers in the same words.

export const C = {
  desk: '#cbcac3',
  fog: '#e2e1db',
  card: '#ffffff',
  soft: '#f1f0ec',
  hair: '#e6e4de',
  graphite: '#2e2e2c',
  coal: '#121211',
  stone: '#4f4d48',
  pebble: '#8a8881',
  signal: '#e2f03a',
  signalDeep: '#a3b300', // signal as a stroke on white
  olive: '#93a31f', // the signal's grown-up sibling: a second series that still belongs
  clay: '#b8735a', // warm third tone, for the rare three-way split
  slate: '#7b8591',
  ember: '#c2502c', // over target, losses — brick, not traffic-light red
  moss: '#2f7d4f', // in target — forest, not lime
  warn: '#b98a1e',
}

/**
 * Metric colours. Two families only: graphite for money, the olive → signal
 * line for results. The second pass gave every metric its own hue and the page
 * turned into a rainbow; colour is now spent on meaning (what is money, what is
 * a result, what is the one thing to look at), and the tiles are told apart by
 * weight, icon and the white card they sit on.
 */
export const M = {
  spend: { c: C.graphite, ink: C.coal, soft: '#ecebe7' },
  leads: { c: C.olive, ink: C.coal, soft: '#f0f3dc' },
  cpl: { c: C.graphite, ink: C.coal, soft: '#ecebe7' },
  qual: { c: C.signal, ink: '#4a5600', soft: '#f4f9cf' },
  cpql: { c: C.graphite, ink: C.coal, soft: '#efeee9' },
  rate: { c: C.graphite, ink: C.coal, soft: '#ecebe7' },
  ctr: { c: C.graphite, ink: C.coal, soft: '#ecebe7' },
  clicks: { c: '#a9a79f', ink: C.stone, soft: C.soft },
  impressions: { c: '#dcdad3', ink: C.stone, soft: C.soft },
}

/** Good / bad as quiet tinted pills, not saturated stickers. */
export const STATUS = {
  good: { bg: '#e2efe6', fg: '#22663e' },
  bad: { bg: '#f8e3da', fg: '#a3401f' },
}

/** EN / DE / RU streams. */
export const LANG_COLOR: Record<string, string> = {
  en: C.graphite,
  de: C.olive,
  ru: C.clay,
}
export const langColor = (lang: string) => LANG_COLOR[lang] || C.stone

export const WA_COLOR = '#3f8f5e'

export const PLATFORM_COLOR: Record<string, string> = {
  facebook: C.graphite,
  instagram: C.clay,
  audience_network: C.olive,
  messenger: C.slate,
  threads: '#b3b1aa',
  unknown: C.pebble,
}

/**
 * Deal stages deepen from a light olive at the qual to a dark olive near the
 * money; the deepest stage actually reached is drawn in the signal colour by the
 * screens themselves.
 */
export function stageTone(depth: number, total: number) {
  const t = total > 1 ? depth / (total - 1) : 0
  const from = [190, 204, 86]
  const to = [72, 84, 12]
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

/** White or coal, whichever reads on top of `color` (hex or rgb()). */
export function inkOn(color: string) {
  const [r, g, b] = rgbOf(color)
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return lum > 0.6 ? C.coal : '#fff'
}

/** `color` at alpha `a`, for soft tinted backgrounds. */
export function tint(color: string, a: number) {
  const [r, g, b] = rgbOf(color)
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

/**
 * Current-status colours: the pipeline on the olive ramp, the won deal in the
 * signal colour, lost in brick, and the stalled ones in distinct greys so two
 * neighbouring legend dots never read as the same status.
 */
const SIDE_TONES = ['#cfcdc6', '#a9a79f', '#7f7d76']
export function statusTone(r: { won: boolean; lost: boolean }, i: number, n: number, side: boolean) {
  if (r.won) return C.signal
  if (r.lost) return C.ember
  if (side) return SIDE_TONES[i % SIDE_TONES.length]
  return stageTone(i, Math.max(2, n))
}
