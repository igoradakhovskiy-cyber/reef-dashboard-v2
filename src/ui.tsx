import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { LANG_LABEL } from './config'
import { C, STATUS, inkOn, langColor } from './theme'

// ------------------------------------------------------------------ icons ----

const PATHS: Record<string, ReactNode> = {
  overview: (
    <>
      <path d="M3 12h4l3-8 4 16 3-8h4" />
    </>
  ),
  deals: (
    <>
      <circle cx="6" cy="6" r="2.2" />
      <circle cx="18" cy="12" r="2.2" />
      <circle cx="6" cy="18" r="2.2" />
      <path d="M8.2 6h3.3a3 3 0 0 1 3 3v.8M8.2 18h3.3a3 3 0 0 0 3-3v-.8" />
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
      <path d="m12 3 9 4.5-9 4.5-9-4.5z" />
      <path d="m3 12 9 4.5 9-4.5M3 16.5 12 21l9-4.5" />
    </>
  ),
  placements: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </>
  ),
  creatives: (
    <>
      <rect x="6" y="2.5" width="12" height="19" rx="3" />
      <path d="m10.5 9.5 4 2.5-4 2.5z" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
      <circle cx="15" cy="6" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="18" r="2" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
      <path d="M20 4v7h-7" />
    </>
  ),
  layoutTop: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M3 9h18" />
    </>
  ),
  layoutSide: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M9 4v16" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  arrow: <path d="M7 17 17 7M9 7h8v8" />,
  chevron: <path d="m9 6 6 6-6 6" />,
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  spark: <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" />,
  wallet: (
    <>
      <rect x="3" y="6.5" width="18" height="13" rx="3" />
      <path d="M3 10h18M15.5 14.5h2" />
      <path d="M6 6.5 15 3.5l1.2 3" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 20.5a7 7 0 0 1 14 0" />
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
  compare: (
    <>
      <rect x="3.5" y="4" width="7" height="16" rx="2.2" />
      <rect x="13.5" y="4" width="7" height="16" rx="2.2" />
      <path d="M6 9.5h2M6 13h2M16 8h2M16 11.5h2M16 15h2" />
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
}

export function Icon({
  name,
  size = 18,
  className = '',
  stroke = 1.6,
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

/** Card heading: a title in the display face, an optional muted line, controls on the right. */
export function PanelHead({
  title,
  sub,
  right,
  hint,
  className = '',
}: {
  title: ReactNode
  sub?: ReactNode
  right?: ReactNode
  hint?: string
  className?: string
}) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-x-4 gap-y-3 ${className}`}>
      <div className="min-w-0">
        <h2 className="font-display text-[22px] leading-tight font-medium text-coal flex items-center gap-2">
          {title}
          {hint && <InfoDot text={hint} />}
        </h2>
        {sub && <p className="mt-1 text-[13px] font-medium text-stone">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

/** Small caption above a number: the "Heart Rate" label from the reference. */
export function Eyebrow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`text-[12px] font-semibold text-stone ${className}`}>{children}</div>
}

// ----------------------------------------------------------------- chips ----

/**
 * Pill toggle group. Active = paper pill, idle = translucent chalk, exactly the
 * filter row of the reference. `dark` is the variant that sits on graphite.
 */
export function Chips<T extends string>({
  value,
  options,
  onChange,
  size = 'md',
  label,
  className = '',
  onFog = false,
}: {
  value: T
  options: { value: T; label: ReactNode; title?: string }[]
  onChange: (v: T) => void
  size?: 'sm' | 'md'
  label?: string
  className?: string
  /** sits on the grey page rather than inside a white card: idle chips go white */
  onFog?: boolean
}) {
  const pad = size === 'sm' ? 'h-8 px-3 text-[12px]' : 'h-10 px-4 text-[13px]'
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`${pad} rounded-full font-semibold whitespace-nowrap transition-all duration-200 ${
              active
                ? 'bg-graphite text-white shadow-[0_8px_18px_-10px_rgba(18,18,17,.7)]'
                : onFog
                  ? 'bg-paper text-stone shadow-[0_4px_12px_-8px_rgba(18,18,17,.35)] hover:text-coal'
                  : 'bg-soft text-stone ring-1 ring-inset ring-black/[.04] hover:bg-[#e8e7e1] hover:text-coal'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function LangTag({ lang, className = '' }: { lang: string; className?: string }) {
  const c = langColor(lang)
  return (
    <span
      className={`inline-flex h-[18px] items-center rounded-full px-1.5 text-[10px] font-bold tracking-wide ${className}`}
      style={{ background: c, color: inkOn(c) }}
    >
      {LANG_LABEL[lang] || lang.toUpperCase()}
    </span>
  )
}

export function Dot({ color, className = '' }: { color: string; className?: string }) {
  return <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${className}`} style={{ background: color }} />
}

/** "—" in the pebble colour, the dashboard's single way of saying "not applicable". */
export const Dash = () => <span className="text-pebble">—</span>

// --------------------------------------------------------------- tooltip ----

interface Anchor {
  cx: number
  top: number
  bottom: number
}

/** Portalled, viewport-clamped bubble — same mechanics as the original InfoDot. */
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
      className="pointer-events-none fixed z-[60] w-max max-w-[min(24rem,calc(100vw-1rem))]
                 whitespace-pre-line rounded-2xl bg-graphite px-3.5 py-2.5
                 text-xs leading-relaxed text-white/85 shadow-[0_18px_40px_-14px_rgba(0,0,0,.55)]"
    >
      {text}
    </div>,
    document.body,
  )
}

/** "?" that explains a number on hover, focus or tap. */
export function InfoDot({ text, tone = 'light' }: { text: string; tone?: 'light' | 'dark' }) {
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

  const look =
    tone === 'dark'
      ? 'border-white/25 text-white/60 hover:border-white/60 hover:text-white'
      : 'border-pebble/70 text-stone hover:border-coal hover:text-coal'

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
        className={`inline-grid h-4 w-4 shrink-0 place-items-center rounded-full border font-sans
                    text-[9px] font-bold cursor-help select-none align-middle transition-colors ${look}`}
      >
        ?
      </span>
      {anchor && <Bubble text={text} anchor={anchor} />}
    </>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-10 text-center text-sm font-medium text-stone">{children}</div>
}

/** In target / over target, as a quiet tinted pill. */
export function Status({ ok, children, size = 'md' }: { ok: boolean; children: ReactNode; size?: 'sm' | 'md' }) {
  const t = ok ? STATUS.good : STATUS.bad
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-bold ${
        size === 'sm' ? 'h-6 px-2 text-[11px]' : 'h-7 px-2.5 text-[11.5px]'
      }`}
      style={{ background: t.bg, color: t.fg }}
    >
      <Icon name={ok ? 'check' : 'arrow'} size={12} stroke={2.6} />
      {children}
    </span>
  )
}
