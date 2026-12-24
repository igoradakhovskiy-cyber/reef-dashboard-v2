import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { LANG_LABEL } from './config'
import { C, M, STATUS, langColor, mix } from './theme'
import { pct } from './lib/format'
import { Spring, reducedMotion } from './lib/spring'

// ------------------------------------------------------------------ icons ----
// Thin stroke icons in the lucide manner, the set of the finance page plus the
// few the ad screens need.

const PATHS: Record<string, ReactNode> = {
  home: (
    <>
      <path d="M3.5 10.5 12 3.5l8.5 7" />
      <path d="M5.5 9v11.5h13V9" />
    </>
  ),
  overview: (
    <>
      <path d="M3.5 10.5 12 3.5l8.5 7" />
      <path d="M5.5 9v11.5h13V9" />
    </>
  ),
  compare: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18M9 10v10M15 10v10" />
    </>
  ),
  deals: (
    <>
      <path d="M3.5 5h17l-6.5 7.5V19l-4 1.5v-8z" />
    </>
  ),
  geo: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </>
  ),
  campaigns: (
    <>
      <path d="m12 3 9 5-9 5-9-5z" />
      <path d="m3 13 9 5 9-5" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 9 5-9 5-9-5z" />
      <path d="m3 13 9 5 9-5" />
    </>
  ),
  placements: (
    <>
      <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
    </>
  ),
  creatives: (
    <>
      <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
      <path d="m10.5 9.5 4 2.5-4 2.5z" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
      <path d="M20 4v7h-7" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  arrow: <path d="M7 17 17 7M8.5 7H17v8.5" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  chevd: <path d="m6 9 6 6 6-6" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
  trend: (
    <>
      <path d="m3 17 6-6 4 4 8-8" />
      <path d="M15 7h6v6" />
    </>
  ),
  pie: (
    <>
      <path d="M21 12.5A9 9 0 1 1 11.5 3v9.5z" />
      <path d="M15 3.4A9 9 0 0 1 20.6 9H15z" />
    </>
  ),
  hex: <path d="M12 2.8 20 7.4v9.2l-8 4.6-8-4.6V7.4z" />,
  wallet: (
    <>
      <rect x="3" y="6" width="18" height="14" rx="2.5" />
      <path d="M6.5 6V5a2 2 0 0 1 2-2h8.5" />
      <path d="M15.5 13h2.5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 20.5a7 7 0 0 1 14 0" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3A6.5 6.5 0 0 1 21.5 20" />
    </>
  ),
  tag: (
    <>
      <path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.8 8.8-8.5 8.5z" />
      <circle cx="8" cy="8" r="1.4" />
    </>
  ),
  star: <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z" />,
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.5" />
      <circle cx="12" cy="12" r="0.8" />
    </>
  ),
  percent: (
    <>
      <path d="M18.5 5.5 5.5 18.5" />
      <circle cx="7.5" cy="7.5" r="2.4" />
      <circle cx="16.5" cy="16.5" r="2.4" />
    </>
  ),
  funnel: <path d="M3.5 5h17l-6.5 7.5V19l-4 1.5v-8z" />,
  route: (
    <>
      <circle cx="6" cy="19" r="2.2" />
      <circle cx="18" cy="5" r="2.2" />
      <path d="M8.2 19h7.3a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7h7.3" />
    </>
  ),
  shield: <path d="M12 3 4.5 6v6c0 4.5 3.2 8 7.5 9 4.3-1 7.5-4.5 7.5-9V6z" />,
  flag: (
    <>
      <path d="M5 21V4" />
      <path d="M5 4h11l-2 4 2 4H5" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5M12 7.8h.01" />
    </>
  ),
  alert: (
    <>
      <path d="M12 7.5v5.5M12 16.5h.01" />
      <circle cx="12" cy="12" r="9" />
    </>
  ),
  logout: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
    </>
  ),
  table: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 10h18M9 10v10" />
    </>
  ),
  board: (
    <>
      <rect x="3" y="3" width="7" height="18" rx="1.5" />
      <rect x="14" y="3" width="7" height="11" rx="1.5" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M10.6 5.6A9 9 0 0 1 12 5.5C18 5.5 21.5 12 21.5 12a17 17 0 0 1-2.7 3.5M6.6 6.6C3.9 8.3 2.5 12 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.6-1.3" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3.5 3.5l17 17" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
}

export function Icon({
  name,
  size = 16,
  className = '',
  stroke = 1.8,
}: {
  name: keyof typeof PATHS | string
  size?: number
  className?: string
  stroke?: number
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden
    >
      {PATHS[name]}
    </svg>
  )
}

// ------------------------------------------------------------ containers ----

export function Panel({
  children,
  className = '',
  style,
}: {
  children: ReactNode
  className?: string
  style?: CSSProperties
}) {
  return (
    <div className={`panel ${className}`} style={style}>
      {children}
    </div>
  )
}

/** Card heading, the finance .card-head: a 15px title with a muted icon, a muted line, controls on the right. */
export function PanelHead({
  title,
  sub,
  right,
  hint,
  icon,
  className = '',
}: {
  title: ReactNode
  sub?: ReactNode
  right?: ReactNode
  hint?: string
  icon?: string
  className?: string
}) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-x-3 gap-y-3 ${className}`}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-[15px] font-[620] leading-snug tracking-[-0.01em] text-coal">
          {icon && <Icon name={icon} size={16} className="text-stone" />}
          {title}
          {hint && <InfoDot text={hint} />}
        </h2>
        {sub && <p className="mt-0.5 text-[12.5px] text-stone">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

/** Small caption above a number. */
export function Eyebrow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`text-[12.5px] text-stone ${className}`}>{children}</div>
}

// ------------------------------------------------------------ segmented ----

/**
 * The white key under the chosen segment. It slides on a spring from wherever it
 * is right now, so a quick second tap bends its way instead of queueing up.
 */
function useThumb(box: RefObject<HTMLDivElement | null>, thumb: RefObject<HTMLSpanElement | null>, value: string) {
  const s = useRef<{ x: Spring; w: Spring } | null>(null)
  useLayoutEffect(() => {
    const el = box.current
    const key = thumb.current
    if (!el || !key) return
    const on = el.querySelector<HTMLElement>('[aria-checked="true"]')
    if (!on) {
      // nothing chosen (dates typed by hand): the key fades where it stood
      key.style.opacity = '0'
      return
    }
    s.current ??= {
      x: new Spring(0, (v) => thumb.current && (thumb.current.style.transform = `translateX(${v}px)`)),
      w: new Spring(0, (v) => thumb.current && (thumb.current.style.width = `${v}px`)),
    }
    const { x, w } = s.current
    const hidden = key.style.opacity !== '1'
    const place = (jump: boolean) => {
      const l = on.offsetLeft
      const width = on.offsetWidth
      if (jump) {
        x.set(l)
        w.set(width)
      } else if (x.target !== l || w.target !== width) {
        x.to(l, { response: 0.3 })
        w.to(width, { response: 0.3 })
      }
    }
    place(hidden || reducedMotion())
    key.style.opacity = '1'
    // a strip wider than its room brings the chosen segment into view
    if (el.scrollWidth > el.clientWidth + 1)
      el.scrollTo({
        left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2,
        behavior: hidden || reducedMotion() ? 'auto' : 'smooth',
      })
    // fonts arriving or the window changing move the segments: follow without a show
    const ro = new ResizeObserver(() => {
      if (x.target !== on.offsetLeft || w.target !== on.offsetWidth) place(true)
    })
    ro.observe(el)
    ro.observe(on)
    return () => ro.disconnect()
  }, [box, thumb, value])
}

/**
 * Marks which edges of a sideways strip hide something (`data-l`, `data-r`), and
 * .edges in index.css fades exactly those.
 */
export function useEdges(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const mark = () => {
      el.toggleAttribute('data-l', el.scrollLeft > 2)
      el.toggleAttribute('data-r', el.scrollLeft + el.clientWidth < el.scrollWidth - 2)
    }
    mark()
    el.addEventListener('scroll', mark, { passive: true })
    const ro = new ResizeObserver(mark)
    ro.observe(el)
    for (const c of el.children) ro.observe(c)
    return () => {
      el.removeEventListener('scroll', mark)
      ro.disconnect()
    }
  }, [ref])
}

/**
 * Content that unfolds under its row and folds back into it. The height runs on a
 * spring, so a second click halfway turns it around from where it is. `clip`, not
 * `hidden`: a scroll container here would break the sticky name columns inside.
 */
export function Collapse({ open, children }: { open: boolean; children: () => ReactNode }) {
  const [shown, setShown] = useState(open)
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const heading = useRef(open)
  const spring = useRef<Spring | null>(null)

  useLayoutEffect(() => {
    if (open && !shown) {
      setShown(true)
      return
    }
    const el = box.current
    const body = inner.current
    if (!el || !body || heading.current === open) return
    heading.current = open
    const s = (spring.current ??= new Spring(0, (v) => {
      if (box.current) box.current.style.height = `${Math.max(0, v)}px`
    }))
    const rest = () => {
      if (open && box.current) {
        box.current.style.height = ''
        box.current.style.overflowY = ''
      }
      if (!open) setShown(false)
    }
    if (reducedMotion()) {
      s.set(open ? body.offsetHeight : 0)
      return rest()
    }
    if (!el.style.height && !open) s.set(body.offsetHeight)
    if (!el.style.height && open) s.set(0)
    el.style.overflowY = 'clip'
    s.to(open ? body.offsetHeight : 0, { response: 0.34, onRest: rest })
  }, [open, shown])

  useEffect(() => () => spring.current?.stop(), [])

  if (!shown) return null
  return (
    <div ref={box} {...(!open && { inert: '' })}>
      <div ref={inner} className="flow-root">
        {children()}
      </div>
    </div>
  )
}

/**
 * Segmented control, the finance .seg: a grey track, the chosen segment as a
 * white key. Same props as the v2 Chips so every screen kept its call.
 */
export function Chips<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  label,
  className = '',
}: {
  value: T
  options: { value: T; label: ReactNode; title?: string }[]
  onChange: (v: T) => void
  size?: 'sm' | 'md'
  label?: string
  className?: string
  /** v2 prop, no longer changes the look */
  onFog?: boolean
}) {
  const pad = size === 'sm' ? 'min-h-[26px] px-2.5 text-[12.5px]' : 'min-h-[28px] px-[11px] text-[13px]'
  const box = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  useThumb(box, thumb, value)

  // one stop for Tab, arrows move the choice — how a radio group is expected to work
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const at = options.findIndex((o) => o.value === value)
    const next = at < 0 ? 0 : (at + step + options.length) % options.length
    onChange(options[next].value)
    box.current?.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus()
  }
  const tabStop = Math.max(0, options.findIndex((o) => o.value === value))

  return (
    <div
      ref={box}
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={`no-scrollbar relative inline-flex max-w-full shrink-0 items-center gap-0.5 overflow-x-auto rounded-[10px] border border-hair bg-soft p-[3px] ${className}`}
    >
      <span
        ref={thumb}
        aria-hidden
        className="absolute bottom-[3px] left-0 top-[3px] rounded-[7px] bg-thumb opacity-0 shadow-[0_1px_2px_rgba(0,0,0,.08),0_0_0_1px_var(--color-hair)]"
      />
      {options.map((o, i) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={i === tabStop ? 0 : -1}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`${pad} seg relative inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] font-semibold ${
              active ? 'text-coal' : 'text-stone hover:text-coal'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** Underlined tabs inside a page — the finance .tabs. */
export function Tabs<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: ReactNode; icon?: string }[]
  onChange: (v: T) => void
  label?: string
}) {
  return (
    <div role="tablist" aria-label={label} className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-hair">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={`-mb-px inline-flex items-center gap-[7px] whitespace-nowrap border-b-2 px-3 py-2.5 text-[13.5px] ${
              on ? 'border-coal font-semibold text-coal' : 'border-transparent font-[540] text-stone hover:text-coal'
            }`}
          >
            {o.icon && <Icon name={o.icon} size={15} />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** Finance .btn: white with an edge; `primary` is the black one. */
export function Btn({
  children,
  onClick,
  primary = false,
  sm = false,
  className = '',
  title,
  href,
  disabled,
}: {
  children: ReactNode
  onClick?: () => void
  primary?: boolean
  sm?: boolean
  className?: string
  title?: string
  href?: string
  disabled?: boolean
}) {
  const cls = `inline-flex items-center gap-[7px] press whitespace-nowrap border font-[560] disabled:pointer-events-none disabled:opacity-40 ${
    sm ? 'h-[30px] rounded-[8px] px-2.5 text-[12.5px]' : 'h-9 rounded-[10px] px-3.5 text-[13.5px]'
  } ${
    primary
      ? 'border-graphite bg-graphite text-onink hover:brightness-[1.15]'
      : 'border-hair2 bg-card text-coal hover:bg-soft'
  } ${className}`
  if (href)
    return (
      <a href={href} target="_blank" rel="noreferrer" className={cls} title={title}>
        {children}
      </a>
    )
  return (
    <button type="button" onClick={onClick} className={cls} title={title} disabled={disabled}>
      {children}
    </button>
  )
}

export function LangTag({ lang, className = '' }: { lang: string; className?: string }) {
  return (
    <span
      className={`inline-flex h-[19px] shrink-0 items-center gap-1 rounded-[6px] border border-hair2 bg-card px-1.5 text-[10.5px] font-semibold tracking-wide text-ink2 ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: langColor(lang) }} />
      {LANG_LABEL[lang] || lang.toUpperCase()}
    </span>
  )
}

export function Dot({ color, className = '' }: { color: string; className?: string }) {
  return <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${className}`} style={{ background: color }} />
}

/** The square swatch of the finance legends. */
export function Sq({ color, className = '' }: { color: string; className?: string }) {
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-[3px] ${className}`} style={{ background: color }} />
}

/** "—" in the faint colour, the dashboard's single way of saying "not applicable". */
export const Dash = () => <span className="text-pebble">—</span>

// --------------------------------------------------------------- pills ----

type Tone = 'good' | 'bad' | 'warn' | 'info' | 'save' | 'mute' | 'out'
const TONE: Record<Tone, CSSProperties> = {
  good: { background: STATUS.good.bg, color: STATUS.good.fg },
  bad: { background: STATUS.bad.bg, color: STATUS.bad.fg },
  warn: { background: STATUS.warn.bg, color: STATUS.warn.fg },
  info: { background: STATUS.info.bg, color: STATUS.info.fg },
  save: { background: M.qual.soft, color: C.qual },
  mute: { background: C.soft, color: C.stone },
  out: { background: C.card, color: C.stone, boxShadow: `inset 0 0 0 1px ${C.hair2}` },
}

/** The finance .pill: small tinted label. */
export function Pill({
  tone = 'mute',
  children,
  icon,
  className = '',
  title,
}: {
  tone?: Tone
  children: ReactNode
  icon?: string
  className?: string
  title?: string
}) {
  return (
    <span
      title={title}
      className={`inline-flex max-w-full items-center gap-1 overflow-hidden text-ellipsis whitespace-nowrap rounded-[6px] px-2 py-0.5 text-[12px] font-[560] leading-normal ${className}`}
      style={TONE[tone]}
    >
      {icon && <Icon name={icon} size={12} stroke={2.2} />}
      {children}
    </span>
  )
}

/** In target / over target, as a quiet tinted pill. */
export function Status({ ok, children }: { ok: boolean; children: ReactNode; size?: 'sm' | 'md' }) {
  return (
    <Pill tone={ok ? 'good' : 'bad'} icon={ok ? 'check' : 'up'}>
      {children}
    </Pill>
  )
}

// --------------------------------------------------------------- tooltip ----

interface Anchor {
  cx: number
  top: number
  bottom: number
}

/** Portalled, viewport-clamped bubble in the finance .tip look: white, edged, shadowed. */
function Bubble({ text, anchor }: { text: string; anchor: Anchor }) {
  const ref = useRef<HTMLDivElement>(null)
  const [style, setStyle] = useState<CSSProperties>({ left: -9999, top: 0, opacity: 0 })

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const pad = 8
    const half = el.offsetWidth / 2
    const above = anchor.top - el.offsetHeight - 10 >= pad
    setStyle({
      left: Math.min(Math.max(anchor.cx, pad + half), window.innerWidth - pad - half),
      top: above ? anchor.top - 8 : anchor.bottom + 8,
      transform: `translate(-50%, ${above ? '-100%' : '0'})`,
      opacity: 1,
    })
  }, [anchor, text])

  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      style={style}
      className="tip-in pointer-events-none fixed z-[70] w-max max-w-[min(22rem,calc(100vw-1rem))] whitespace-pre-line
                 rounded-[10px] border border-hair2 bg-card px-3 py-2.5 text-[12.5px] leading-relaxed text-ink2
                 shadow-[0_12px_32px_rgba(24,24,27,.14),0_2px_6px_rgba(24,24,27,.06)]"
    >
      {text}
    </div>,
    document.body,
  )
}

/** Small "i" that explains a number on hover, focus or tap. */
export function InfoDot({ text }: { text: string; tone?: 'light' | 'dark' }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [anchor, setAnchor] = useState<Anchor | null>(null)

  const open = () => {
    const r = ref.current?.getBoundingClientRect()
    if (r) setAnchor({ cx: r.left + r.width / 2, top: r.top, bottom: r.bottom })
  }
  const close = () => setAnchor(null)

  useEffect(() => {
    if (!anchor) return
    const hide = () => setAnchor(null)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [anchor])

  return (
    <>
      <span
        ref={ref}
        role="button"
        tabIndex={0}
        aria-label={text}
        onMouseEnter={open}
        onMouseLeave={close}
        onFocus={open}
        onBlur={close}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close()
        }}
        onClick={(e) => {
          e.stopPropagation()
          e.preventDefault()
          anchor ? close() : open()
        }}
        className="hit relative inline-grid shrink-0 cursor-help place-items-center align-middle text-pebble transition-colors hover:text-coal"
      >
        <Icon name="info" size={14} stroke={1.9} />
      </span>
      {anchor && <Bubble text={text} anchor={anchor} />}
    </>
  )
}

/** Follows the pointer: the hover card of the hexagons and mini charts. */
export function FloatTip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: x + 14, top: y + 14 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const w = el.offsetWidth
    const h = el.offsetHeight
    setPos({
      left: x + 14 + w > window.innerWidth - 8 ? x - 14 - w : x + 14,
      top: y + 14 + h > window.innerHeight - 8 ? y - 14 - h : y + 14,
    })
  }, [x, y])
  return createPortal(
    <div
      ref={ref}
      style={pos}
      className="pointer-events-none fixed z-[70] grid min-w-[190px] max-w-[280px] gap-[3px] rounded-[10px] border border-hair2
                 bg-card px-3 py-2.5 text-[12.5px] shadow-[0_12px_32px_rgba(24,24,27,.14),0_2px_6px_rgba(24,24,27,.06)]"
    >
      {children}
    </div>,
    document.body,
  )
}

/** One label / value line inside a tooltip. */
export function TipRow({ label, value, color }: { label: ReactNode; value: ReactNode; color?: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="inline-flex items-center gap-1.5 text-stone">
        {color && <Sq color={color} />}
        {label}
      </span>
      <span className="tabular font-[560] text-coal">{value}</span>
    </div>
  )
}

/** Recharts tooltip content in the finance look. */
export function ChartTip({
  active,
  payload,
  label,
  rows,
  title,
}: {
  active?: boolean
  payload?: { payload: Record<string, number> }[]
  label?: string
  rows: { key: string; label: string; color: string; fmt: (v: number) => string }[]
  title?: (label: string) => string
}) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="grid min-w-[190px] gap-[3px] rounded-[10px] border border-hair2 bg-card px-3 py-2.5 text-[12.5px] shadow-[0_12px_32px_rgba(24,24,27,.14),0_2px_6px_rgba(24,24,27,.06)]">
      <b className="font-[620] text-coal">{title ? title(label || '') : label}</b>
      {rows.map((r) => (
        <TipRow key={r.key} label={r.label} color={r.color} value={r.fmt(p[r.key])} />
      ))}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="px-1.5 py-8 text-center text-[13.5px] text-stone">{children}</div>
}

// ------------------------------------------------------------ small viz ----

/** The coloured part of a track: a full-width bar slid into place, so only `transform` moves. */
function Fill({ pct: p, color, radius }: { pct: number; color: string; radius: number }) {
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ borderRadius: radius }}>
      <div className="fill h-full" style={{ borderRadius: radius, background: color, transform: `translateX(${p - 100}%)` }} />
    </div>
  )
}

/** 10px meter, the finance .meter. */
export function Meter({ value, color, max = 100, tick }: { value: number; color: string; max?: number; tick?: number }) {
  const w = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div className="relative h-2.5 rounded-[5px] bg-soft2">
      <Fill pct={w} color={color} radius={5} />
      {tick !== undefined && max > 0 && (
        <span
          className="absolute -bottom-[3px] -top-[3px] w-[2px] rounded-[1px] bg-coal"
          style={{ left: `calc(${Math.min(100, (tick / max) * 100)}% - 1px)` }}
        />
      )}
    </div>
  )
}

/** 6px track under a list row, the finance .track. */
export function Track({ value, max, color, className = '' }: { value: number; max: number; color: string; className?: string }) {
  return (
    <div className={`relative h-1.5 rounded-[3px] bg-soft2 ${className}`}>
      <Fill pct={max > 0 ? Math.min(100, (Math.max(0, value) / max) * 100) : 0} color={color} radius={3} />
    </div>
  )
}

/** Thin bars over time (the finance KPI sparkline). `tip` renders on hover per bar. */
export function ThinBars({
  values,
  color,
  height = 34,
  tip,
}: {
  values: number[]
  color: string
  height?: number
  tip?: (i: number) => ReactNode
}) {
  const [hover, setHover] = useState<{ i: number; x: number; y: number } | null>(null)
  const n = values.length
  const step = 14
  const W = Math.max(1, n * step)
  const max = Math.max(1e-9, ...values)
  // the nearest bar under the pointer, all along the strip: no dead gaps between
  // the bars, and a finger can be drawn across them
  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const k = Math.min(r.width / W, r.height / height) || 1
    const i = Math.min(n - 1, Math.max(0, Math.floor((e.clientX - r.left) / k / step)))
    setHover({ i, x: e.clientX, y: e.clientY })
  }
  const end = () => setHover(null)
  return (
    <div
      className="relative touch-pan-y"
      onPointerDown={tip && scrub}
      onPointerMove={tip && scrub}
      onPointerLeave={end}
      onPointerCancel={end}
      onPointerUp={(e) => e.pointerType !== 'mouse' && end()}
    >
      <svg viewBox={`0 0 ${W} ${height}`} preserveAspectRatio="xMinYMid meet" className="block h-[34px] w-full" aria-hidden>
        {values.map((v, i) => {
          const h = Math.max(2, (v / max) * (height - 2))
          return (
            <rect
              key={i}
              x={i * step + 4}
              y={height - h}
              width={5}
              height={h}
              rx={2}
              fill={color}
              fillOpacity={hover && hover.i !== i ? 0.35 : 1}
            />
          )
        })}
      </svg>
      {tip && hover && (
        <FloatTip x={hover.x} y={hover.y}>
          {tip(hover.i)}
        </FloatTip>
      )}
    </div>
  )
}

// ------------------------------------------------------------- hexagon ----

export interface HexPart {
  label: string
  value: number
  color: string
  /** extra lines in the hover card */
  rows?: [string, string][]
}

function roundPoly(P: [number, number][], rad: number) {
  const pts = P.filter((p, i) => {
    const q = P[(i - 1 + P.length) % P.length]
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.6
  })
  const n = pts.length
  const f = (p: number[]) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`
  let d = ''
  for (let i = 0; i < n; i++) {
    const p = pts[i]
    const a = pts[(i - 1 + n) % n]
    const b = pts[(i + 1) % n]
    const la = Math.hypot(a[0] - p[0], a[1] - p[1])
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1])
    const c = Math.min(rad, la / 2.1, lb / 2.1)
    const s = [p[0] + ((a[0] - p[0]) * c) / la, p[1] + ((a[1] - p[1]) * c) / la]
    const e = [p[0] + ((b[0] - p[0]) * c) / lb, p[1] + ((b[1] - p[1]) * c) / lb]
    d += (i ? 'L' : 'M') + f(s) + 'Q' + f(p) + ' ' + f(e)
  }
  return d + 'Z'
}

let hexSeq = 0

/**
 * The finance page's signature chart: shares by angle inside a rounded hexagon,
 * every slice a radial gradient from a pale centre to its full colour.
 */
export function HexPie({
  parts,
  size = 208,
  fmt,
  aria = 'Структура',
}: {
  parts: HexPart[]
  size?: number
  fmt: (v: number) => string
  aria?: string
}) {
  const [hover, setHover] = useState<{ i: number; x: number; y: number } | null>(null)
  const [uid] = useState(() => 'hx' + ++hexSeq)
  const items = parts.filter((p) => p.value > 0.0001)
  const sum = items.reduce((t, p) => t + p.value, 0)
  const cx = size / 2
  const cy = size / 2
  const R = size / 2 - 3
  const r = R * Math.cos(Math.PI / 6)
  const rad = (d: number) => (d * Math.PI) / 180
  const bd = (deg: number) => {
    let d = (((deg - 30) % 60) + 60) % 60
    if (d > 30) d -= 60
    return r / Math.cos(rad(d))
  }
  const pt = (deg: number, dist: number): [number, number] => [cx + dist * Math.cos(rad(deg)), cy + dist * Math.sin(rad(deg))]
  const hexPts = [0, 1, 2, 3, 4, 5].map((k) => pt(k * 60, R))

  const slices: { d: string; grad: string; i: number; label?: { x: number; y: number; v: string; name: string } }[] = []
  let a = -90
  items.forEach((p, i) => {
    const share = p.value / sum
    const sweep = share * 360
    const a0 = a
    const a1 = a + sweep
    a = a1
    let P: [number, number][]
    if (items.length === 1) P = hexPts
    else {
      P = [[cx, cy], pt(a0, bd(a0))]
      for (let k = Math.floor(a0 / 60) + 1; k * 60 < a1 - 0.01; k++) if (k * 60 > a0 + 0.01) P.push(pt(k * 60, R))
      P.push(pt(a1, bd(a1)))
    }
    let label
    if (sweep >= 46 || items.length === 1) {
      const mid = (a0 + a1) / 2
      const dist = bd(mid) * (sweep > 200 ? 0.42 : 0.6)
      const [lx, ly] = items.length === 1 ? [cx, cy] : pt(mid, dist)
      const room = items.length === 1 ? R * 1.4 : 2 * dist * Math.sin(rad(Math.min(sweep, 180) / 2)) - 8
      const maxCh = Math.floor(room / 6.1)
      const nm = p.label.length > maxCh ? p.label.slice(0, Math.max(0, maxCh - 1)) + '…' : p.label
      label = { x: lx, y: ly, v: pct(share * 100, 1), name: maxCh >= 4 ? nm : '' }
    }
    slices.push({ d: roundPoly(P, R * (items.length === 1 ? 0.12 : 0.085)), grad: `${uid}-${i}`, i, label })
  })

  const hp = hover ? items[hover.i] : null
  return (
    <div className="hexwrap shrink-0" onMouseLeave={() => setHover(null)}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`${aria}: ${items.map((p) => `${p.label} ${pct((p.value / sum) * 100, 1)}`).join(', ')}`}
      >
        <defs>
          {items.map((p, i) => (
            <radialGradient key={i} id={`${uid}-${i}`} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r={R}>
              <stop offset="0" stopColor={mix(p.color, C.card, 0.74)} />
              <stop offset=".5" stopColor={mix(p.color, C.card, 0.4)} />
              <stop offset="1" stopColor={mix(p.color, C.card, 0.06)} />
            </radialGradient>
          ))}
        </defs>
        {!items.length && (
          <>
            <path d={roundPoly(hexPts, R * 0.12)} fill={C.soft2} />
            <text x={cx} y={cy + 4} textAnchor="middle" className="hl">
              нет данных
            </text>
          </>
        )}
        {slices.map((s) => (
          <path
            key={s.i}
            data-i={s.i}
            d={s.d}
            fill={`url(#${s.grad})`}
            stroke={C.card}
            strokeWidth={3.5}
            strokeLinejoin="round"
            onMouseMove={(e) => setHover({ i: s.i, x: e.clientX, y: e.clientY })}
          />
        ))}
        {slices.map(
          (s) =>
            s.label && (
              <g key={'t' + s.i} pointerEvents="none">
                <text x={s.label.x} y={s.label.y + (s.label.name ? -1 : 5)} textAnchor="middle" className="hv">
                  {s.label.v}
                </text>
                {s.label.name && (
                  <text x={s.label.x} y={s.label.y + 13} textAnchor="middle" className="hl">
                    {s.label.name}
                  </text>
                )}
              </g>
            ),
        )}
      </svg>
      {hp && hover && (
        <FloatTip x={hover.x} y={hover.y}>
          <b className="font-[620] text-coal">{hp.label}</b>
          <TipRow label="Сумма" value={fmt(hp.value)} />
          <TipRow label="Доля" value={pct((hp.value / sum) * 100, 1)} />
          {hp.rows?.map(([k, v]) => <TipRow key={k} label={k} value={v} />)}
        </FloatTip>
      )}
    </div>
  )
}

/** Hexagon with the summary on its right: a big figure and the legend rows — the finance hexBlock. */
export function HexBlock({
  parts,
  big,
  bigSub,
  fmt,
  size = 196,
  total = true,
  extra,
  aria,
}: {
  parts: HexPart[]
  big?: ReactNode
  bigSub?: ReactNode
  fmt: (v: number) => string
  size?: number
  total?: boolean
  extra?: ReactNode
  aria?: string
}) {
  const sum = parts.reduce((t, p) => t + Math.max(0, p.value), 0) || 1
  return (
    <div className="hexblock">
      <HexPie parts={parts} size={size} fmt={fmt} aria={aria} />
      <div className="hexside grid min-w-0 gap-3">
        {big !== undefined && (
          <div className="flex flex-wrap items-baseline gap-2">
            <b className="fig text-[34px] leading-none text-coal">{big}</b>
            {bigSub && <span className="text-[13.5px] text-stone">{bigSub}</span>}
          </div>
        )}
        <div className="border-t border-hair">
          {parts.map((p) => (
            <HexRow key={p.label} color={p.color} label={p.label} value={fmt(p.value)} share={p.value > 0 ? pct((p.value / sum) * 100, 1) : '—'} />
          ))}
          {total && parts.length > 1 && <HexRow label="Итого" value={fmt(sum)} share="100%" total />}
        </div>
        {extra}
      </div>
    </div>
  )
}

export function HexRow({
  color,
  label,
  value,
  share,
  total = false,
}: {
  color?: string
  label: ReactNode
  value: ReactNode
  share?: ReactNode
  total?: boolean
}) {
  return (
    <div
      className={`grid grid-cols-[minmax(0,1fr)_auto_3.8em] items-center gap-2.5 py-2 text-[13.5px] ${
        total ? 'font-semibold' : 'border-b border-hair'
      }`}
    >
      <span className="flex min-w-0 items-center gap-2">
        {color && <Sq color={color} />}
        <em className="truncate not-italic">{label}</em>
      </span>
      <b className="tabular whitespace-nowrap font-semibold">{value}</b>
      <span className="tabular text-right text-[12.5px] text-stone">{share}</span>
    </div>
  )
}

/** A key figure in a grey tile — the finance .kv cell. */
export function Kv({
  label,
  value,
  sub,
  children,
  className = '',
  style,
}: {
  label: ReactNode
  value: ReactNode
  sub?: ReactNode
  children?: ReactNode
  className?: string
  style?: CSSProperties
}) {
  return (
    <div className={`grid content-start gap-[3px] rounded-[11px] border border-hair bg-soft px-[13px] py-[11px] ${className}`} style={style}>
      <div className="text-[12.5px] text-stone">{label}</div>
      <div className="fig fig-s text-[20px] font-[640] leading-tight text-coal">{value}</div>
      {sub && <div className="text-[12px] text-stone">{sub}</div>}
      {children}
    </div>
  )
}
