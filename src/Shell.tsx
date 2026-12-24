import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CrmDaily, CrmHealth, DailyRow, Dataset, Lang, Metrics } from './types'
import { LANGS } from './types'
import {
  aggregate,
  dailySeries,
  filterRows,
  splitByLang,
  type DateBasis,
  type Filters,
  type Index,
  type Preset,
} from './lib/data'
import { compact, dateFull, dateHuman, int, money, moneySmart, num1, pct, plural } from './lib/format'
import { CRM_SOURCE_NOTE, LANG_LABEL, QUAL_HINT, REFRESH_URL, STALE_AFTER_HOURS, isAdmin } from './config'
import { ALARM, C, M, STATUS, iconOn, langColor } from './theme'
import { ThemeToggle } from './ThemeToggle'
import { Btn, Chips, FloatTip, Icon, InfoDot, Meter, Pill, Status, ThinBars, TipRow, useEdges } from './ui'
import { reducedMotion } from './lib/spring'

export type TabId = 'overview' | 'compare' | 'deals' | 'geo' | 'campaigns' | 'placements' | 'creatives'
export interface Tab {
  id: TabId
  label: string
  title: string
  icon: string
  /** the sidebar section it sits under, as «Капитал и цели» on the finance page */
  section?: string
  /** one line under the page title */
  lede?: string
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

const MONTH_NOM = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']
export const planMonth = (ds: Dataset) => MONTH_NOM[Number(ds.date_max.slice(5, 7)) - 1]

/** `$12,3k` — the short money of the finance sidebar. */
const moneyShort = (n: number) => '$' + compact(n)

/** The finance logo mark: a conic ring in the four meaning colours. */
function LogoMark({ size = 22, hole = 'var(--color-side)' }: { size?: number; hole?: string }) {
  return (
    <span
      aria-hidden
      className="relative shrink-0 rounded-[7px]"
      style={{
        width: size,
        height: size,
        background: `conic-gradient(from 210deg, ${C.leads}, ${C.qual}, ${C.spend}, ${C.free}, ${C.leads})`,
      }}
    >
      <span className="absolute rounded-[3px]" style={{ inset: size * 0.27, background: hole }} />
    </span>
  )
}
export { LogoMark }

// -------------------------------------------------------------- sidebar ----

/**
 * The finance sidebar: logo, screens (with counts), sections, the stream list
 * where the finance page lists its accounts, and the quiet footer with the data
 * time and the way out. From 900px down it turns into a sticky top strip with
 * the screens as a sideways-scrolling row.
 */
export function Sidebar({
  ds,
  idx,
  filters,
  setFilters,
  tabs,
  tab,
  setTab,
  counts,
  onLogout,
}: {
  ds: Dataset
  idx: Index
  filters: Filters
  setFilters: (f: Filters) => void
  tabs: Tab[]
  tab: TabId
  setTab: (t: TabId) => void
  counts: Partial<Record<TabId, number>>
  onLogout?: () => void
}) {
  const f = freshness(ds)
  // spend per stream for the chosen dates, whatever stream is picked — the account balances
  const streams = useMemo(() => {
    const all = filterRows(ds, idx, { ...filters, lang: 'all' })
    return { total: aggregate(all).spend, split: splitByLang(all, idx) }
  }, [ds, idx, filters])

  // on phones the screens are a strip: the current one must be in sight after a
  // switch, wherever the switch came from
  const strip = useRef<HTMLElement>(null)
  const settled = useRef(false)
  useEdges(strip)
  useLayoutEffect(() => {
    const el = strip.current
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!el || !on) return
    if (el.scrollWidth > el.clientWidth + 1) {
      const left = el.scrollLeft + on.getBoundingClientRect().left - el.getBoundingClientRect().left
      el.scrollTo({
        left: left - (el.clientWidth - on.offsetWidth) / 2,
        behavior: settled.current && !reducedMotion() ? 'smooth' : 'auto',
      })
    }
    settled.current = true
  }, [tab])

  let lastSection: string | undefined
  return (
    <aside
      aria-label="Навигация"
      className="bar bar-side sticky top-0 z-25 flex items-center gap-2 px-3 py-2 pt-[max(8px,env(safe-area-inset-top))]
                 nav:h-screen nav:flex-col nav:items-stretch nav:gap-1 nav:overflow-y-auto nav:px-3 nav:py-3.5
                 xl:top-3.5 xl:h-[calc(100vh-28px)]"
    >
      <div className="flex items-center gap-[9px] text-[16px] font-[650] tracking-[-0.02em] nav:px-2 nav:pb-3.5 nav:pt-1">
        <LogoMark />
        <span className="hidden truncate nav:inline">{ds.project}</span>
      </div>

      <nav
        ref={strip}
        data-tabbar
        role="tablist"
        aria-label="Разделы дашборда"
        className="edges no-scrollbar flex min-w-0 flex-1 gap-0.5 overflow-x-auto nav:grid nav:flex-none nav:overflow-visible"
      >
        {tabs.map((t) => {
          const head = t.section && t.section !== lastSection ? t.section : null
          lastSection = t.section
          const on = t.id === tab
          const n = counts[t.id]
          return (
            <div key={t.id} className="contents">
              {head && <div className="hidden px-2.5 pb-1.5 pt-4 text-[12.5px] font-[520] text-stone nav:block">{head}</div>}
              <button
                type="button"
                role="tab"
                aria-selected={on}
                aria-current={on ? 'page' : undefined}
                data-tab={t.id}
                onClick={() => setTab(t.id)}
                className={`press-soft flex min-h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-[9px] px-2.5 py-[7px] text-left text-[13.5px] nav:w-full nav:py-2 nav:text-[14px] ${
                  on ? 'bg-soft2 font-[620] text-coal' : 'font-[520] text-ink2 hover:bg-soft2 hover:text-coal'
                }`}
              >
                <Icon name={t.icon} size={16} className={`hidden min-[521px]:block ${on ? 'text-coal' : 'text-stone'}`} />
                <span>{t.label}</span>
                {n !== undefined && n > 0 && (
                  <b className="tabular ml-auto hidden text-[12px] font-medium text-stone nav:inline">{int(n)}</b>
                )}
              </button>
            </div>
          )
        })}
      </nav>
      <ThemeToggle phone />

      {/* streams — where the finance page lists its accounts */}
      {streams.split.length > 1 && (
        <div className="hidden nav:block">
          <div className="flex items-center gap-1.5 px-2.5 pb-1.5 pt-4 text-[12.5px] font-[520] text-stone">Потоки</div>
          <div className="grid gap-0.5">
            <StreamRow
              code="∑"
              color={C.coal}
              name="Все потоки"
              value={moneyShort(streams.total)}
              on={filters.lang === 'all'}
              onClick={() => setFilters({ ...filters, lang: 'all' })}
            />
            {streams.split.map((s) => (
              <StreamRow
                key={s.lang}
                code={LANG_LABEL[s.lang]}
                color={langColor(s.lang)}
                name={`Поток ${LANG_LABEL[s.lang]}`}
                value={moneyShort(s.metrics.spend)}
                sub={s.metrics.leads ? `CPL ${moneySmart(s.metrics.cpl)}` : undefined}
                on={filters.lang === s.lang}
                onClick={() => setFilters({ ...filters, lang: filters.lang === s.lang ? 'all' : s.lang })}
              />
            ))}
          </div>
        </div>
      )}

      <div className="mt-auto hidden gap-0.5 border-t border-hair pt-3.5 nav:grid">
        <div
          className="flex items-center gap-2 px-2.5 py-1.5 text-[12.5px] text-stone"
          title={
            f.stale
              ? `Обновление не приходило ${Math.floor(f.ageHours)} ч — обычно каждые 3 ч`
              : 'Обновляется автоматически каждые 3 часа'
          }
        >
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ background: f.stale ? C.ember : C.moss }}
          />
          <span className="tabular">
            Данные на {f.at}
            {f.stale && <span style={{ color: STATUS.bad.fg }}> · {Math.floor(f.ageHours)} ч назад</span>}
          </span>
        </div>
        {isAdmin() && (
          <a
            href={REFRESH_URL}
            target="_blank"
            rel="noreferrer"
            className="press-soft flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-[14px] font-[520] text-ink2 hover:bg-soft2 hover:text-coal"
            title="Открыть GitHub Actions и нажать Run workflow — пересборка занимает ~2 минуты"
          >
            <Icon name="refresh" size={16} className="text-stone" />
            Обновить данные
          </a>
        )}
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="press-soft flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[14px] font-[520] text-ink2 hover:bg-soft2 hover:text-coal"
          >
            <Icon name="logout" size={16} className="text-stone" />
            Выйти
          </button>
        )}
      </div>
    </aside>
  )
}

function StreamRow({
  code,
  color,
  name,
  value,
  sub,
  on,
  onClick,
}: {
  code: string
  color: string
  name: string
  value: string
  sub?: string
  on: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`press-soft grid w-full grid-cols-[26px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-[9px] px-2.5 py-[7px] text-left ${
        on ? 'bg-soft2' : 'hover:bg-soft2'
      }`}
    >
      <span className="grid h-6 w-6 place-items-center rounded-[7px] text-[10px] font-bold" style={{ background: color, color: iconOn(color) }}>
        {code}
      </span>
      <span className="min-w-0">
        <span className={`block truncate text-[13.5px] ${on ? 'font-[620]' : 'font-[560]'}`}>{name}</span>
        {sub && <span className="tabular block text-[11.5px] text-stone">{sub}</span>}
      </span>
      <span className="tabular whitespace-nowrap text-[12.5px] text-stone">{value}</span>
    </button>
  )
}

// -------------------------------------------------------------- top bar ----

/** Sticky top bar of the content column: breadcrumbs left, the stream switch right. */
export function TopBar({
  ds,
  current,
  filters,
  setFilters,
}: {
  ds: Dataset
  current: Tab
  filters: Filters
  setFilters: (f: Filters) => void
}) {
  return (
    <header className="bar sticky top-0 z-20 hidden items-center gap-3.5 px-6 py-3 nav:flex">
      <div className="flex min-w-0 items-center gap-2 whitespace-nowrap text-[13.5px]">
        <span className="truncate text-stone">{ds.project}</span>
        <Icon name="chevron" size={13} className="text-pebble" />
        <b className="font-semibold">{current.title}</b>
      </div>
      <div className="ml-auto flex items-center gap-2.5">
        <StaleChip ds={ds} />
        <LangChips ds={ds} filters={filters} setFilters={setFilters} />
        <ThemeToggle />
        {isAdmin() && (
          <Btn primary href={REFRESH_URL} title="Открыть GitHub Actions и нажать Run workflow — пересборка занимает ~2 минуты">
            <Icon name="refresh" size={15} />
            Обновить
          </Btn>
        )}
      </div>
    </header>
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
  if (langOptions.length < 2) return null
  return (
    <Chips
      label="Поток"
      value={filters.lang}
      onChange={(v) => setFilters({ ...filters, lang: v })}
      options={[{ value: 'all' as const, label: 'Все потоки' }, ...langOptions]}
    />
  )
}

// ------------------------------------------------------------ page head ----

/**
 * Title, one line about the screen, and the period — always on screen with its
 * dates editable in place (no button to open first). On phones the stream switch
 * joins it, since the top bar is gone there.
 */
export function PageHead({
  ds,
  title,
  lede,
  filters,
  setFilters,
  presets,
  dates = true,
}: {
  ds: Dataset
  title: string
  lede?: string
  filters: Filters
  setFilters: (f: Filters) => void
  presets: Preset[]
  dates?: boolean
}) {
  const line = useRef<HTMLDivElement>(null)
  useEdges(line)
  const activePreset = presets.find((p) => p.from === filters.from && p.to === filters.to)?.key
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 max-w-[720px]">
        <h1 key={title} className="rise text-[21px] font-[650] leading-tight">
          {title}
        </h1>
        {lede && <p className="mt-[3px] text-[13.5px] text-stone">{lede}</p>}
      </div>
      {/* on phones: the presets on one line, the dates on the next — both in sight */}
      <div className="flex w-full min-w-0 flex-wrap items-center gap-2 nav:w-auto nav:justify-end">
        {dates && (
            <Chips
              label="Период"
              className="max-sm:flex max-sm:w-full max-sm:[&>.seg]:flex-auto max-sm:[&>.seg]:px-1.5 max-sm:[&>.seg]:text-[12.5px]"
              value={(activePreset || '') as string}
              onChange={(k) => {
                const p = presets.find((x) => x.key === k)
                if (p) setFilters({ ...filters, from: p.from, to: p.to })
              }}
              options={presets.map((p) => ({ value: p.key, label: p.label, title: `${dateFull(p.from)} – ${dateFull(p.to)}` }))}
            />
        )}
        <div ref={line} className="edges no-scrollbar -mx-3.5 flex min-w-0 items-center gap-2 overflow-x-auto px-3.5 max-sm:w-[calc(100%+28px)] sm:mx-0 sm:px-0 nav:overflow-visible">
        {dates ? (
            <DateRange ds={ds} filters={filters} setFilters={setFilters} custom={!activePreset} />
        ) : (
          <span className="inline-flex h-9 shrink-0 items-center gap-[7px] rounded-[10px] border border-hair2 bg-card px-3.5 text-[13.5px] font-[560] text-ink2">
            <Icon name="calendar" size={15} className="text-stone" />
            Все данные с {dateFull(ds.date_min)} по {dateFull(ds.date_max)}
          </span>
        )}
        <span className="flex shrink-0 items-center gap-2 nav:hidden">
          <StaleChip ds={ds} />
          <LangChips ds={ds} filters={filters} setFilters={setFilters} />
        </span>
        </div>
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
  /** dates picked by hand rather than by a preset: the field takes the active edge */
  custom: boolean
}) {
  const input = 'tabular min-w-0 bg-transparent text-[13px] font-[560] text-coal outline-none'
  return (
    <label
      className={`flex h-9 shrink-0 items-center gap-2 rounded-[10px] border bg-card px-3 transition-colors ${
        custom ? 'border-blue shadow-[0_0_0_3px_rgba(37,125,224,.12)]' : 'border-hair2 hover:bg-soft'
      }`}
    >
      <Icon name="calendar" size={15} className="text-stone" />
      <input
        type="date"
        aria-label="С даты"
        value={filters.from}
        min={ds.date_min}
        max={filters.to}
        onChange={(e) => setFilters({ ...filters, from: e.target.value || ds.date_min })}
        className={input}
      />
      <span className="text-stone">–</span>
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

// ----------------------------------------------------------------- KPIs ----

interface Bucket {
  from: string
  to: string
  spend: number
  leads: number
  qual: number
}

/** Days rolled into at most `max` bars, so a whole year still reads as a sparkline. */
function buckets(rows: DailyRow[], crmRows: CrmDaily[] | null, max = 16): Bucket[] {
  const pts = dailySeries(rows, crmRows)
  const size = Math.max(1, Math.ceil(pts.length / max))
  const out: Bucket[] = []
  for (let i = 0; i < pts.length; i += size) {
    const chunk = pts.slice(i, i + size)
    out.push({
      from: chunk[0].date,
      to: chunk[chunk.length - 1].date,
      spend: chunk.reduce((s, p) => s + p.spend, 0),
      leads: chunk.reduce((s, p) => s + p.leads, 0),
      qual: chunk.reduce((s, p) => s + (p.qual_leads || 0), 0),
    })
  }
  return out
}

const bucketTitle = (b: Bucket) => (b.from === b.to ? dateHuman(b.from) : `${dateHuman(b.from)} – ${dateHuman(b.to)}`)

interface KpiProps {
  label: string
  icon: string
  color: string
  value: string
  hint?: string
  pill?: React.ReactNode
  note?: React.ReactNode
  viz?: React.ReactNode
  valueColor?: string
}

/**
 * The six numbers that answer «how is it going», above every screen, in the
 * finance KPI tile: a coloured icon square, the label, a pill on the right, the
 * big figure, one muted line and a small picture at the foot.
 */
export function Vitals({
  ds,
  metrics: m,
  rows,
  crmRows,
  days,
}: {
  ds: Dataset
  metrics: Metrics
  rows: DailyRow[]
  crmRows: CrmDaily[] | null
  /** days in the chosen period, for the per-day pace when the month has no plan */
  days: number
}) {
  const month = monthToDate(ds)
  const mName = planMonth(ds)
  const hasCrm = m.qual_leads !== null
  // a zero in the plan means «no target set»: no plan pill, no target meter, no «в цели»
  const p = ds.plan
  const cplOk = m.cpl <= p.cpl
  const cpqlOk = (m.cpql ?? 0) <= p.cpql
  const bs = useMemo(() => buckets(rows, crmRows), [rows, crmRows])
  const d = Math.max(1, days)
  const pace = (v: number, fmt: (n: number) => string) => (
    <>
      ≈ <b className="font-semibold text-coal">{fmt(v / d)}</b> в день
    </>
  )
  const planPill = (v: number, t: number, what: string) =>
    t > 0 ? (
      <Pill tone="out" title={`План на ${mName}: ${what} — ${pct((v / t) * 100, 1)}, фильтр периода не влияет`}>
        {pct((v / t) * 100, 1)} плана
      </Pill>
    ) : undefined
  const planNote = (v: number, t: number, fmt: (n: number) => string) => (
    <>
      {mName}: <b className="font-semibold text-coal">{fmt(v)}</b> из {fmt(t)}
    </>
  )
  const sparkTip = (key: 'spend' | 'leads' | 'qual', label: string, color: string, fmt: (n: number) => string) => (i: number) => (
    <>
      <b className="font-[620]">{bucketTitle(bs[i])}</b>
      <TipRow label={label} value={fmt(bs[i][key])} color={color} />
    </>
  )
  // without a target, a price tile shows its own trend: the price of each bar's days
  const priceBars = (num: 'spend', den: 'leads' | 'qual', label: string, unit: string) => {
    const vals = bs.map((b) => (b[den] ? b[num] / b[den] : 0))
    const seen = vals.filter((v) => v > 0)
    const total = den === 'leads' ? m.leads : m.qual_leads || 0
    return {
      // too few days with a price for a trend: the formula itself, so the tile is never blank
      note:
        seen.length > 1
          ? `по дням от ${moneySmart(Math.min(...seen))} до ${moneySmart(Math.max(...seen))}`
          : `${money(m.spend)} расхода / ${int(total)} ${unit}`,
      viz:
        seen.length > 1 ? (
          <ThinBars
            values={vals}
            color={C.ink2}
            tip={(i) => (
              <>
                <b className="font-[620]">{bucketTitle(bs[i])}</b>
                <TipRow label={label} value={vals[i] ? moneySmart(vals[i]) : '—'} color={C.ink2} />
              </>
            )}
          />
        ) : undefined,
    }
  }
  const cplTrend = priceBars('spend', 'leads', 'Цена лида', plural(m.leads, 'лид', 'лида', 'лидов'))
  const cpqlTrend = priceBars('spend', 'qual', 'Цена квала', plural(m.qual_leads || 0, 'квал', 'квала', 'квалов'))

  const items: KpiProps[] = [
    {
      label: 'Расход',
      icon: 'wallet',
      color: M.spend.c,
      value: money(m.spend),
      pill: planPill(month.spend, p.budget, `${money(month.spend)} из ${money(p.budget)}`),
      note: p.budget > 0 ? planNote(month.spend, p.budget, money) : pace(m.spend, money),
      viz: bs.length > 1 && <ThinBars values={bs.map((b) => b.spend)} color={M.spend.c} tip={sparkTip('spend', 'Расход', M.spend.c, money)} />,
    },
    {
      label: 'Лиды',
      icon: 'user',
      color: M.leads.c,
      value: int(m.leads),
      pill: planPill(month.leads, p.leads, `${int(month.leads)} из ${int(p.leads)}`),
      note: p.leads > 0 ? planNote(month.leads, p.leads, int) : pace(m.leads, num1),
      viz: bs.length > 1 && <ThinBars values={bs.map((b) => b.leads)} color={M.leads.c} tip={sparkTip('leads', 'Лиды', M.leads.c, int)} />,
    },
    {
      label: 'Цена лида',
      icon: 'tag',
      color: C.coal,
      value: m.leads ? moneySmart(m.cpl) : '—',
      pill: m.leads && p.cpl > 0 ? <Status ok={cplOk}>{cplOk ? 'в цели' : 'выше цели'}</Status> : undefined,
      note: p.cpl > 0 ? `цель ≤ ${money(p.cpl)}` : m.leads ? cplTrend.note : 'нет лидов за период',
      viz: m.leads > 0 && (p.cpl > 0 ? <TargetMeter v={m.cpl} t={p.cpl} ok={cplOk} /> : cplTrend.viz),
    },
    {
      label: 'Квал-лиды',
      icon: 'star',
      color: M.qual.c,
      hint: QUAL_HINT,
      value: hasCrm ? int(m.qual_leads!) : '—',
      pill: hasCrm ? planPill(month.qual_leads || 0, p.qual, `${int(month.qual_leads || 0)} из ${int(p.qual)}`) : undefined,
      note: !hasCrm ? 'ждёт CRM' : p.qual > 0 ? planNote(month.qual_leads || 0, p.qual, int) : pace(m.qual_leads || 0, num1),
      viz: hasCrm && bs.length > 1 && <ThinBars values={bs.map((b) => b.qual)} color={M.qual.c} tip={sparkTip('qual', 'Квал-лиды', M.qual.c, int)} />,
    },
    {
      label: 'Цена квала',
      icon: 'target',
      color: C.coal,
      hint: QUAL_HINT,
      value: m.qual_leads ? moneySmart(m.cpql!) : '—',
      pill: m.qual_leads && p.cpql > 0 ? <Status ok={cpqlOk}>{cpqlOk ? 'в цели' : 'выше цели'}</Status> : undefined,
      note: !m.qual_leads ? 'нет квалов за период' : p.cpql > 0 ? `цель ≤ ${money(p.cpql)}` : cpqlTrend.note,
      viz: !!m.qual_leads && (p.cpql > 0 ? <TargetMeter v={m.cpql!} t={p.cpql} ok={cpqlOk} /> : cpqlTrend.viz),
    },
    {
      label: 'Квалификация',
      icon: 'percent',
      color: M.rate.c,
      value: hasCrm ? pct(m.qual_rate!, 1) : '—',
      note: hasCrm ? `из ${int(m.crm_leads || 0)} лидов в CRM` : undefined,
      // same 34px slot as the bars and the target meters, so all six pictures sit on one line
      viz: hasCrm && (
        <div className="py-3">
          <Meter value={m.qual_rate || 0} color={M.rate.c} />
        </div>
      ),
    },
  ]

  return (
    <div className="@container">
      <div className="grid grid-cols-2 gap-2.5 @[600px]:grid-cols-3 @[600px]:gap-3.5 @[1060px]:grid-cols-6">
        {items.map((it) => (
          <Kpi key={it.label} {...it} />
        ))}
      </div>
    </div>
  )
}

function Kpi({ label, icon, color, value, hint, pill, note, viz }: KpiProps) {
  // One fixed skeleton for all six tiles: title, a pill row of fixed height (empty
  // when there is no pill), the figure, a two-line note, the picture at the foot.
  // With the pill sharing the title row, it wrapped in some tiles and not in
  // others, and the big figures stood at different heights.
  return (
    <div className="kpi-dots relative grid min-w-0 grid-rows-[auto_auto_auto_auto_1fr] overflow-hidden rounded-[14px] border border-hair bg-card px-3.5 pb-3.5 pt-3.5 shadow-[0_1px_2px_rgba(24,24,27,.04)] sm:px-[18px] sm:pt-4">
      <div className="relative z-[1] flex min-w-0 items-center gap-2 text-[13.5px] font-[520] text-ink2">
        <span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px]" style={{ background: color, color: iconOn(color) }}>
          <Icon name={icon} size={12} stroke={2.1} />
        </span>
        <span className="truncate">{label}</span>
        {hint && <InfoDot text={hint} />}
      </div>
      <div className="relative z-[1] mt-2 flex h-[22px] min-w-0 items-center">{pill}</div>
      <div className="fig relative z-[1] mt-1.5 whitespace-nowrap text-[25px] leading-[1.15] text-coal sm:text-[30px]">{value}</div>
      <div className="relative z-[1] mt-0.5 min-h-[38px] text-[12.5px] leading-[19px] text-stone">{note}</div>
      <div className="relative z-[1] mt-2 self-end">{viz}</div>
    </div>
  )
}

/** A price against its target: the fill is the price, the black tick is the target. */
function TargetMeter({ v, t, ok }: { v: number; t: number; ok: boolean }) {
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const max = Math.max(v, t) * 1.25
  return (
    <div onMouseMove={(e) => setTip({ x: e.clientX, y: e.clientY })} onMouseLeave={() => setTip(null)} className="py-3">
      <Meter value={v} max={max} tick={t} color={ok ? C.moss : C.ember} />
      {tip && (
        <FloatTip x={tip.x} y={tip.y}>
          <TipRow label="Факт" value={moneySmart(v)} />
          <TipRow label="Цель" value={money(t)} />
          <TipRow label={ok ? 'Запас' : 'Перерасход'} value={pct((Math.abs(t - v) / t) * 100, 1)} />
        </FloatTip>
      )}
    </div>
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
    <div className="grid gap-3">
      {broken.map(({ id, h }) => (
        <div
          key={id}
          role="status"
          className="grid grid-cols-[26px_minmax(0,1fr)] gap-3 rounded-[14px] border px-4 py-3.5"
          style={{ borderColor: ALARM.line, background: ALARM.bg }}
        >
          <span className="grid h-[26px] w-[26px] place-items-center rounded-full" style={{ background: STATUS.bad.bg, color: STATUS.bad.fg }}>
            <Icon name="alert" size={14} stroke={2} />
          </span>
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold text-coal">
              {h.stale ? 'Данные заморожены' : 'Данные под вопросом'}
              {h.tab && <span className="font-normal text-stone"> · лист «{h.tab}»</span>}
            </div>
            <p className="mt-1 text-[13px] leading-relaxed text-ink2">{h.message}</p>
            {h.hint && <p className="mt-1 text-[13px] leading-relaxed text-ink2">{h.hint}</p>}
            {h.stale && h.frozen_at && (
              <p className="mt-2 text-[12.5px] leading-relaxed text-stone">
                {AFFECTED[id] || 'Показатели с этого листа'} показывают последние достоверные данные от{' '}
                <span className="font-semibold text-coal">{stamp(h.frozen_at)}</span>. Реклама Meta и второй лист CRM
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
                <Btn sm primary href={REFRESH_URL}>
                  Обновить данные
                </Btn>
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
    <span title={stale.map(({ h }) => `${h.tab}: ${h.message || ''}`).join('\n')}>
      <Pill tone="bad" icon="alert">
        CRM на {dateFull(worst.h.frozen_at!.slice(0, 10))}
      </Pill>
    </span>
  )
}

// --------------------------------------------------------------- footer ----

export function Footer({ ds }: { ds: Dataset }) {
  const f = freshness(ds)
  return (
    <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-hair pt-4 text-[12px] text-stone">
      <span>
        {ds.project} · Meta Ads, кабинет {ds.account.name} · Meta Marketing API{ds.crm && ' + выгрузка CRM'}
        <span className="nav:hidden"> · данные на {f.at}</span>
      </span>
      <span>
        Обновляется автоматически каждые 3 часа · лид = событие «lead» · {CRM_SOURCE_NOTE}
      </span>
    </footer>
  )
}
