import { useEffect, useRef, useState } from 'react'
import type { CrmDaily, CrmHealth, DailyRow, Dataset, Lang, Metrics } from './types'
import { LANGS } from './types'
import { aggregate, type DateBasis, type Filters, type Index, type Preset } from './lib/data'
import { dateFull, dateHuman, int, money, moneySmart, pct } from './lib/format'
import { CRM_SOURCE_NOTE, LANG_LABEL, QUAL_HINT, REFRESH_URL, STALE_AFTER_HOURS, isAdmin } from './config'
import { C, M } from './theme'
import { Chips, Icon, InfoDot, Status } from './ui'

export type TabId = 'overview' | 'compare' | 'deals' | 'geo' | 'campaigns' | 'placements' | 'creatives'
export interface Tab {
  id: TabId
  label: string
  title: string
  icon: string
}

/** Everything a screen needs; App computes it once for the current filter. */
export interface ScreenProps {
  ds: Dataset
  idx: Index
  filters: Filters
  rows: DailyRow[]
  crmRows: CrmDaily[] | null
  metrics: Metrics
  basis: DateBasis
  setBasis: (b: DateBasis) => void
}

// -------------------------------------------------------------- helpers ----

const stamp = (iso: string) =>
  new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export function periodLabel(f: Filters) {
  return `${dateHuman(f.from)} – ${dateHuman(f.to)}`
}

function freshness(ds: Dataset) {
  const ageHours = (Date.now() - Date.parse(ds.generated_at)) / 3_600_000
  return { ageHours, stale: ageHours > STALE_AFTER_HOURS, at: stamp(ds.generated_at) }
}

/** Month-to-date of the latest data month, all streams — what the plan is measured against. */
export function monthToDate(ds: Dataset) {
  const prefix = ds.date_max.slice(0, 7)
  return aggregate(
    ds.daily.filter((r) => r.date.startsWith(prefix)),
    ds.crm ? ds.crm.daily.filter((r) => r.date.startsWith(prefix)) : null,
  )
}

function useMedia(query: string) {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatch(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return match
}

/** Collapses the top band once the page is scrolled; hysteresis so it never flickers at the edge. */
export function useCompact() {
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const on = () => {
      const y = window.scrollY
      setCompact((c) => (c ? y > 24 : y > 72))
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return compact
}

/** «Desa Harmonis 2» → DH, «Lagoon Resort» → LR: the first letters of the first two words. */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')

export function Monogram({
  size = 40,
  ring = C.graphite,
  text,
}: {
  size?: number
  ring?: string
  text: string
}) {
  return (
    <span
      className="relative grid shrink-0 place-items-center rounded-full bg-[#4a4a47] font-display font-medium text-white"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      aria-hidden
    >
      {text}
      <span
        className="absolute -right-0.5 -top-0.5 rounded-full border-2 bg-signal"
        style={{ width: size * 0.32, height: size * 0.32, borderColor: ring }}
      />
    </span>
  )
}

const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)' // the iOS sheet curve

// --------------------------------------------------- top band (desktop) ----

/**
 * The graphite band with the screen tabs. On wide screens the page title sits in
 * a «folder tab» cut out of the band. Once the page scrolls, the band dissolves
 * and the tabs gather into a floating glass capsule in the middle — the way the
 * tab bars of current iOS apps shrink away from the content.
 */
export function TopBand({
  ds,
  tabs,
  tab,
  current,
  setTab,
  counts,
  compact,
}: {
  ds: Dataset
  tabs: Tab[]
  tab: TabId
  current: Tab
  setTab: (t: TabId) => void
  counts: Partial<Record<TabId, number>>
  compact: boolean
}) {
  const wide = useMedia('(min-width: 1440px)')
  // where the pills start when the band is open: after the folder tab and its curve, or after the monogram
  const openLeft = wide ? 364 : 76
  const tr = `all 520ms ${EASE}`

  return (
    <header className="pointer-events-none sticky top-0 z-30 hidden h-[76px] md:block">
      {/* the band itself — fades away as the capsule forms */}
      <div
        className="absolute inset-0 bg-graphite"
        style={{ opacity: compact ? 0 : 1, transition: `opacity 420ms ${EASE}` }}
      />

      {/* folder tab with the screen title. Only the top-LEFT corner is rounded:
          the top edge has to run straight into the S-curve, or a notch opens. */}
      {wide && (
        <div
          className="absolute bottom-0 left-3 w-[288px]"
          style={{
            opacity: compact ? 0 : 1,
            transform: compact ? 'translateY(-14px)' : 'none',
            transition: tr,
          }}
        >
          <div className="relative flex h-[62px] items-end rounded-tl-[26px] bg-fog pb-2 pl-6">
            <div className="min-w-0">
              <div className="text-[11.5px] font-semibold text-stone">{ds.project}</div>
              <div key={current.id} className="rise truncate font-display text-[32px] font-normal leading-[1.05] text-coal">
                {current.title}
              </div>
            </div>
            <svg
              className="absolute bottom-0 left-[calc(100%-1px)] h-[62px] w-[60px]"
              viewBox="0 0 60 62"
              preserveAspectRatio="none"
              aria-hidden
            >
              <path d="M0 0 C32 0 27 62 60 62 L0 62 Z" fill={C.fog} />
            </svg>
          </div>
        </div>
      )}

      {!wide && (
        <div
          className="absolute left-6 top-1/2 -translate-y-1/2"
          style={{ opacity: compact ? 0 : 1, transition: tr }}
        >
          <Monogram size={36} text={initials(ds.project)} />
        </div>
      )}

      {/* the tabs: inline in the band when open, a centred glass capsule when compact */}
      <nav
        data-tabbar
        role="tablist"
        aria-label="Разделы дашборда"
        className="no-scrollbar pointer-events-auto absolute top-1/2 flex items-center overflow-x-auto"
        style={{
          left: compact ? '50%' : `${openLeft}px`,
          transform: compact ? 'translate(-50%, -50%)' : 'translate(0, -50%)',
          maxWidth: compact ? 'calc(100% - 32px)' : `calc(100% - ${openLeft + 16}px)`,
          gap: compact ? 4 : 6,
          padding: compact ? 5 : 0,
          borderRadius: 999,
          background: compact ? 'rgba(38, 38, 36, 0.78)' : 'rgba(38, 38, 36, 0)',
          backdropFilter: compact ? 'blur(18px) saturate(1.6)' : 'none',
          WebkitBackdropFilter: compact ? 'blur(18px) saturate(1.6)' : 'none',
          boxShadow: compact
            ? '0 18px 40px -18px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.12)'
            : '0 0 0 rgba(0,0,0,0)',
          transition: tr,
        }}
      >
        {tabs.map((t) => {
          const active = t.id === tab
          const n = counts[t.id]
          return (
            <button
              key={t.id}
              data-tab={t.id}
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`flex shrink-0 items-center gap-2 rounded-full font-semibold ${
                active
                  ? 'bg-white text-coal shadow-[0_8px_20px_-10px_rgba(0,0,0,.6)]'
                  : compact
                    ? 'text-white/80 hover:bg-white/10 hover:text-white'
                    : 'bg-[#4a4a47] text-white/85 hover:bg-[#5a5a56] hover:text-white'
              }`}
              style={{
                height: compact ? 38 : 48,
                paddingLeft: compact ? 12 : 13,
                paddingRight: compact ? 14 : 17,
                fontSize: compact ? 13 : 14,
                transition: tr,
              }}
            >
              <Icon name={t.icon} size={compact ? 16 : 18} className={active ? 'text-coal' : 'text-white/70'} />
              {t.label}
              {n !== undefined && n > 0 && (
                <span
                  className={`tabular rounded-full px-1.5 py-px text-[11px] font-bold ${
                    active ? 'bg-signal text-coal' : 'bg-white/15 text-white'
                  }`}
                >
                  {int(n)}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {isAdmin() && (
        <a
          href={REFRESH_URL}
          target="_blank"
          rel="noreferrer"
          className="pointer-events-auto absolute right-6 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-graphite2 text-white/80 hover:text-white"
          style={{ opacity: compact ? 0 : 1, visibility: compact ? 'hidden' : 'visible', transition: tr }}
          title="Открыть GitHub Actions и нажать Run workflow — пересборка занимает ~2 минуты"
          aria-label="Обновить данные"
        >
          <Icon name="refresh" size={18} />
        </a>
      )}
    </header>
  )
}

// ------------------------------------------------------- phone: header ----

/** Phones: a plain title bar that scrolls away — the sections live in the bottom bar. */
export function MobileHeader({ ds, current }: { ds: Dataset; current: Tab }) {
  const f = freshness(ds)
  return (
    <div className="flex items-center gap-3 bg-graphite px-4 pb-4 pt-[max(16px,env(safe-area-inset-top))] md:hidden">
      <Monogram size={38} text={initials(ds.project)} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[11.5px] font-semibold text-white/60">{ds.project}</div>
        <div key={current.id} className="rise truncate font-display text-[26px] font-medium leading-tight text-white">
          {current.title}
        </div>
      </div>
      <span className="flex shrink-0 items-center gap-1.5 text-[11.5px] font-semibold text-white/70">
        <span className="h-2 w-2 rounded-full" style={{ background: f.stale ? C.ember : '#7fd19b' }} />
        {f.at}
      </span>
    </div>
  )
}

// --------------------------------------------------- phone: bottom bar ----

/**
 * Phones: sections in a floating glass bar at the thumb, like an iOS tab bar.
 * Six sections do not fit 375px, so it scrolls sideways and keeps the active
 * one in view.
 */
export function BottomBar({
  tabs,
  tab,
  setTab,
  counts,
}: {
  tabs: Tab[]
  tab: TabId
  setTab: (t: TabId) => void
  counts: Partial<Record<TabId, number>>
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>(`[data-tab="${tab}"]`)
    el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
  }, [tab])

  return (
    <nav
      aria-label="Разделы дашборда"
      className="fixed inset-x-3 z-40 rounded-[30px] p-1.5 md:hidden"
      style={{
        bottom: 'max(12px, env(safe-area-inset-bottom))',
        background: 'rgba(38, 38, 36, 0.8)',
        backdropFilter: 'blur(20px) saturate(1.6)',
        WebkitBackdropFilter: 'blur(20px) saturate(1.6)',
        boxShadow: '0 20px 44px -18px rgba(0,0,0,.6), inset 0 1px 0 rgba(255,255,255,.12)',
      }}
    >
      <div ref={ref} data-tabbar className="no-scrollbar flex gap-1 overflow-x-auto">
        {tabs.map((t) => {
          const active = t.id === tab
          const n = counts[t.id]
          return (
            <button
              key={t.id}
              data-tab={t.id}
              onClick={() => setTab(t.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex h-[58px] min-w-[72px] shrink-0 flex-col items-center justify-center gap-1 rounded-[24px] px-2.5 transition-colors duration-300 ${
                active ? 'bg-white text-coal' : 'text-white/75 active:bg-white/10'
              }`}
            >
              <span className="relative">
                <Icon name={t.icon} size={21} stroke={1.8} />
                {n !== undefined && n > 0 && (
                  <span
                    className={`tabular absolute -right-3.5 -top-1.5 rounded-full px-1 text-[9.5px] font-bold leading-[15px] ${
                      active ? 'bg-signal text-coal' : 'bg-white/20 text-white'
                    }`}
                  >
                    {int(n)}
                  </span>
                )}
              </span>
              <span className="text-[10.5px] font-semibold leading-none">{t.label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

// -------------------------------------------------------------- vitals ----

interface VitalProps {
  label: string
  icon: string
  /** quals get the signal chip; everything else is graphite */
  accent?: boolean
  value: string
  unit?: '$' | '%'
  hint?: string
  foot: React.ReactNode
}

/**
 * The six numbers that answer "how is it going", visible above every screen.
 * Each sits in its own white tile; the tiles are told apart by icon, weight and
 * the plan bar, not by six different hues. The only accent is the qual — the
 * number the whole campaign is bought for.
 */
export function Vitals({ ds, metrics: m }: { ds: Dataset; metrics: Metrics }) {
  const month = monthToDate(ds)
  const hasCrm = m.qual_leads !== null
  const cplOk = m.cpl <= ds.plan.cpl
  const cpqlOk = (m.cpql ?? 0) <= ds.plan.cpql
  // a zero in the plan means «no target set»: no bar, no «в цели» chip
  const p = ds.plan

  const items: VitalProps[] = [
    {
      label: 'Расход',
      icon: 'wallet',
      unit: '$',
      value: int(m.spend),
      foot: p.budget > 0 ? <PlanBar v={month.spend} t={p.budget} color={M.spend.c} /> : <Note />,
    },
    {
      label: 'Лиды',
      icon: 'user',
      value: int(m.leads),
      foot: p.leads > 0 ? <PlanBar v={month.leads} t={p.leads} color={M.leads.c} /> : <Note />,
    },
    {
      label: 'Цена лида',
      icon: 'tag',
      unit: '$',
      value: moneySmart(m.cpl).replace('$', ''),
      foot:
        p.cpl > 0 ? (
          <Status ok={cplOk}>{cplOk ? `в цели ≤ ${money(p.cpl)}` : `выше цели ${money(p.cpl)}`}</Status>
        ) : (
          <Note />
        ),
    },
    {
      label: 'Квал-лиды',
      icon: 'star',
      accent: true,
      value: hasCrm ? int(m.qual_leads!) : '—',
      hint: QUAL_HINT,
      foot: !hasCrm ? (
        <Note>ждёт CRM</Note>
      ) : p.qual > 0 ? (
        <PlanBar v={month.qual_leads || 0} t={p.qual} color={M.qual.c} deep />
      ) : (
        <Note />
      ),
    },
    {
      label: 'Цена квала',
      icon: 'target',
      unit: m.qual_leads ? '$' : undefined,
      value: m.qual_leads ? moneySmart(m.cpql!).replace('$', '') : '—',
      hint: QUAL_HINT,
      foot: !m.qual_leads ? (
        <Note>нет квалов за период</Note>
      ) : p.cpql > 0 ? (
        <Status ok={cpqlOk}>{cpqlOk ? `в цели ≤ ${money(p.cpql)}` : `выше цели ${money(p.cpql)}`}</Status>
      ) : (
        <Note />
      ),
    },
    {
      label: '% квалификации',
      icon: 'percent',
      unit: hasCrm ? '%' : undefined,
      value: hasCrm ? pct(m.qual_rate!, 1).replace('%', '') : '—',
      foot: hasCrm ? <Note>из {int(m.crm_leads || 0)} лидов в CRM</Note> : <Note />,
    },
  ]

  return (
    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
      {items.map((it) => (
        <Vital key={it.label} {...it} />
      ))}
    </div>
  )
}

function Vital({ label, icon, accent = false, value, unit, hint, foot }: VitalProps) {
  return (
    <div className="panel flex min-w-0 flex-col rounded-[24px] p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <span
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${accent ? 'bg-signal text-coal' : 'bg-graphite text-white'}`}
        >
          <Icon name={icon} size={15} stroke={2} />
        </span>
        <span className="truncate text-[12.5px] font-bold text-stone">{label}</span>
        {hint && <InfoDot text={hint} />}
      </div>
      <div className="mt-3 flex items-baseline gap-1 whitespace-nowrap font-display text-coal">
        {unit === '$' && <span className="text-[20px] font-medium text-stone">$</span>}
        <span className="tabular text-[30px] font-medium leading-none tracking-[-0.01em] sm:text-[36px]">{value}</span>
        {unit === '%' && <span className="text-[18px] font-medium text-stone">%</span>}
      </div>
      <div className="mt-auto pt-3">{foot}</div>
    </div>
  )
}

function PlanBar({ v, t, color, deep = false }: { v: number; t: number; color: string; deep?: boolean }) {
  const p = t > 0 ? (v / t) * 100 : 0
  return (
    <div>
      <div className="hatch h-2 overflow-hidden rounded-full">
        <div
          className="h-full rounded-full"
          style={{
            width: `${Math.min(100, p)}%`,
            background: color,
            boxShadow: deep ? `inset 0 0 0 1px ${C.signalDeep}` : undefined,
          }}
        />
      </div>
      <div className="mt-1.5 text-[11.5px] font-semibold text-stone">
        план месяца <span className="tabular text-coal">{pct(p, 1)}</span>
      </div>
    </div>
  )
}

const Note = ({ children }: { children?: React.ReactNode }) => (
  <div className="text-[11.5px] font-semibold text-stone">{children}</div>
)

// -------------------------------------------------------------- filters ----

export function FilterRow({
  ds,
  filters,
  setFilters,
  presets,
  dates = true,
}: {
  ds: Dataset
  filters: Filters
  setFilters: (f: Filters) => void
  presets: Preset[]
  /** off on screens that pick their own periods («Срез»): only the stream filter applies there */
  dates?: boolean
}) {
  const activePreset = presets.find((p) => p.from === filters.from && p.to === filters.to)?.key
  const f = freshness(ds)

  return (
    // phones: one sideways-scrolling strip instead of several wrapped rows
    <div className="no-scrollbar -mx-4 flex items-center gap-2.5 overflow-x-auto px-4 pb-1 pt-5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 xl:pt-6">
      {dates ? (
        <>
          <Chips
            label="Период"
            className="shrink-0 flex-nowrap sm:flex-wrap"
            onFog
            value={(activePreset || '') as string}
            onChange={(k) => {
              const p = presets.find((x) => x.key === k)
              if (p) setFilters({ ...filters, from: p.from, to: p.to })
            }}
            options={presets.map((p) => ({ value: p.key, label: p.label, title: `${dateFull(p.from)} – ${dateFull(p.to)}` }))}
          />

          {/* always on screen: the dates in force, editable in place */}
          <DateRange ds={ds} filters={filters} setFilters={setFilters} custom={!activePreset} />
        </>
      ) : (
        <span className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-paper px-4 text-[13px] font-semibold text-stone shadow-[0_4px_12px_-8px_rgba(18,18,17,.35)]">
          <Icon name="calendar" size={16} />
          Все данные с {dateFull(ds.date_min)} по {dateFull(ds.date_max)}
        </span>
      )}

      <div className="ml-auto flex shrink-0 items-center gap-2.5">
        <span className="hidden md:inline-flex">
          <Freshness f={f} />
        </span>
        <StaleChip ds={ds} />
        <LangChips ds={ds} filters={filters} setFilters={setFilters} />
      </div>
    </div>
  )
}

function DateRange({
  ds,
  filters,
  setFilters,
  custom,
}: {
  ds: Dataset
  filters: Filters
  setFilters: (f: Filters) => void
  /** dates picked by hand rather than by a preset: the field takes the active look */
  custom: boolean
}) {
  const input = `bg-transparent tabular text-[13px] font-semibold outline-none min-w-0 ${
    custom ? 'text-white [color-scheme:dark]' : 'text-coal [color-scheme:light]'
  }`
  return (
    <label
      className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 transition-colors ${
        custom
          ? 'bg-graphite text-white/70 shadow-[0_8px_18px_-10px_rgba(18,18,17,.7)]'
          : 'bg-paper text-stone shadow-[0_4px_12px_-8px_rgba(18,18,17,.35)]'
      }`}
    >
      <Icon name="calendar" size={16} />
      <input
        type="date"
        aria-label="С даты"
        value={filters.from}
        min={ds.date_min}
        max={filters.to}
        onChange={(e) => setFilters({ ...filters, from: e.target.value || ds.date_min })}
        className={input}
      />
      <span>–</span>
      <input
        type="date"
        aria-label="По дату"
        value={filters.to}
        min={filters.from}
        max={ds.date_max}
        onChange={(e) => setFilters({ ...filters, to: e.target.value || ds.date_max })}
        className={input}
      />
    </label>
  )
}

function Freshness({ f }: { f: ReturnType<typeof freshness> }) {
  return (
    <span
      className="inline-flex h-10 items-center gap-2 rounded-full px-3 text-[12.5px] font-semibold text-stone"
      title={
        f.stale
          ? `Обновление не приходило ${Math.floor(f.ageHours)} ч — обычно каждые 3 ч`
          : 'Обновляется автоматически каждые 3 часа'
      }
    >
      <span
        className={`h-2 w-2 rounded-full ${f.stale ? '' : 'animate-pulse'}`}
        style={{ background: f.stale ? C.ember : C.moss }}
      />
      <span className="tabular">данные на {f.at}</span>
      {f.stale && <span style={{ color: C.ember }}>· {Math.floor(f.ageHours)} ч назад</span>}
    </span>
  )
}

function LangChips({
  ds,
  filters,
  setFilters,
}: {
  ds: Dataset
  filters: Filters
  setFilters: (f: Filters) => void
}) {
  const present = new Set(ds.campaigns.map((c) => c.lang))
  const langOptions = LANGS.filter((l) => present.has(l)).map((l: Lang) => ({ value: l, label: LANG_LABEL[l] }))
  // a single language leaves nothing to filter
  if (langOptions.length < 2) return null
  return (
    <Chips
      label="Поток"
      className="flex-nowrap sm:flex-wrap"
      onFog
      value={filters.lang}
      onChange={(v) => setFilters({ ...filters, lang: v })}
      options={[{ value: 'all' as const, label: 'Все потоки' }, ...langOptions]}
    />
  )
}

// --------------------------------------------------------- crm banners ----

const AFFECTED: Record<string, string> = {
  client_data: 'Лиды CRM, % квалификации и «текущий статус» сделок',
  stages: 'Квал-лиды, CPQL и вся воронка по этапам (включая цены этапов)',
}

function brokenSources(ds: Dataset): { id: string; h: CrmHealth }[] {
  const src = ds.crm?.health_sources
  if (src) {
    return (['client_data', 'stages'] as const)
      .map((id) => ({ id, h: src[id] }))
      .filter((x) => x.h && !x.h.ok)
  }
  const h = ds.crm?.health
  return h && !h.ok ? [{ id: 'client_data', h }] : []
}

/** Shown only when a CRM sheet is broken: which numbers are frozen, since when, how it heals. */
export function Banners({ ds }: { ds: Dataset }) {
  const broken = brokenSources(ds)
  if (!broken.length) return null
  return (
    <div className="mt-5 space-y-3">
      {broken.map(({ id, h }) => (
        <div
          key={id}
          role="status"
          className="flex items-start gap-3 rounded-[24px] border-2 bg-white px-5 py-4"
          style={{ borderColor: C.ember }}
        >
          <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-ember text-[12px] font-bold text-white">
            !
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-bold text-coal">
              {h.stale ? 'Данные заморожены' : 'Данные под вопросом'}
              {h.tab && <span className="font-medium text-stone"> · лист «{h.tab}»</span>}
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-stone">{h.message}</p>
            {h.hint && <p className="mt-1 text-[13px] leading-relaxed text-stone">{h.hint}</p>}
            {h.stale && h.frozen_at && (
              <p className="mt-2 text-[12.5px] leading-relaxed text-stone">
                {AFFECTED[id] || 'Показатели с этого листа'} показывают последние достоверные данные от{' '}
                <span className="font-bold text-coal">{stamp(h.frozen_at)}</span>. Реклама Meta и второй лист CRM
                обновляются как обычно.
              </p>
            )}
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-stone">
              <span>проверено {stamp(h.checked_at)}</span>
              {h.baseline_rows_total != null && (
                <span className="tabular">
                  строк на листе: {h.rows_total} (было {h.baseline_rows_total})
                </span>
              )}
              {isAdmin() ? (
                <a
                  href={REFRESH_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-full bg-ember px-3 py-1 font-bold text-white"
                >
                  Обновить данные
                </a>
              ) : (
                <span>после исправления данные подтянутся в течение 3 часов</span>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function StaleChip({ ds }: { ds: Dataset }) {
  const stale = brokenSources(ds).filter(({ h }) => h.stale && h.frozen_at)
  if (!stale.length) return null
  const worst = stale.reduce((a, b) => (a.h.frozen_at! < b.h.frozen_at! ? a : b))
  return (
    <span
      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-ember px-3 text-[12px] font-bold text-white"
      title={stale.map(({ h }) => `${h.tab}: ${h.message || ''}`).join('\n')}
    >
      CRM на {dateFull(worst.h.frozen_at!.slice(0, 10))}
    </span>
  )
}

// --------------------------------------------------------------- footer ----

export function Footer({ ds }: { ds: Dataset }) {
  return (
    <footer className="mt-12 flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-5 text-[12px] font-medium text-stone">
      <span>
        {ds.project} · Meta Ads, кабинет {ds.account.name} · Meta Marketing API{ds.crm && ' + выгрузка CRM'}
      </span>
      <span>
        Обновляется автоматически каждые 3 часа · лид = событие «lead» · {CRM_SOURCE_NOTE}
      </span>
    </footer>
  )
}
