import { useMemo, useRef, useState, type ReactNode } from 'react'
import type { CrmDaily, DailyRow, Metrics } from './types'
import {
  addDays,
  aggregate,
  daysBetween,
  deepStages,
  filterCrm,
  filterRows,
  hasStatusSnapshot,
  lostTotal,
  maxDate,
  stageFunnel,
  statusBoard,
  statusTotals,
  type DateBasis,
  type Filters,
  type StageRow,
} from './lib/data'
import { int, money, moneySmart, num1, pct } from './lib/format'
import { BASIS_HINT, BASIS_LABEL, QUAL_HINT, STAGE_HINT, STATUS_HINT, stageLabel } from './config'
import { C, M, STATUS, inkOn, stageTone, statusTone } from './theme'
import { Chips, Icon, InfoDot, Panel, PanelHead } from './ui'
import type { ScreenProps } from './Shell'
import Campaigns from './Campaigns'
import Creatives from './Creatives'

/**
 * «Срез»: the same numbers as the rest of the dashboard, one column per period,
 * newest on the left. Every column is computed by the functions the other
 * screens use for their own date filter, so a month here is exactly what the
 * overview shows for that month — nothing is re-derived.
 */

type Mode = 'month' | '14' | '7'
type View = 'campaigns' | 'creatives'

interface Period {
  key: string
  label: string
  sub: string
  /** why the period is short: «идёт» for the running one, «с 16 июн» for the clipped first */
  tag?: string
  from: string
  to: string
  /** shorter than a full period: its totals are not comparable, its rates still are */
  partial: boolean
}

interface Column {
  p: Period
  f: Filters
  rows: DailyRow[]
  crm: CrmDaily[] | null
  m: Metrics
  funnel: Map<string, StageRow>
  /** current status -> leads, for a CRM without stage history */
  statuses: Map<string, number>
  lost: number
  camps: number
  creatives: number
}

const MONTHS = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
]
const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
const dayMon = (iso: string) => `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1]}`

function lastDayOf(ym: string) {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}
function prevMonth(ym: string) {
  const [y, m] = ym.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

/** How many rolling windows to show: enough to see a trend, few enough to read. */
const WINDOWS: Record<'7' | '14', number> = { '7': 8, '14': 6 }

function buildPeriods(dateMin: string, dateMax: string, mode: Mode): Period[] {
  const out: Period[] = []
  if (mode === 'month') {
    const multiYear = dateMin.slice(0, 4) !== dateMax.slice(0, 4)
    for (let ym = dateMax.slice(0, 7); ym >= dateMin.slice(0, 7); ym = prevMonth(ym)) {
      const start = `${ym}-01`
      const end = lastDayOf(ym)
      const from = maxDate(start, dateMin)
      const to = end < dateMax ? end : dateMax
      const running = to < end
      const clipped = from > start
      const mi = Number(ym.slice(5, 7)) - 1
      out.push({
        key: ym,
        label: MONTHS[mi] + (multiYear ? ` ${ym.slice(0, 4)}` : ''),
        sub: `${Number(from.slice(8))}–${Number(to.slice(8))} ${MON[mi]}`,
        tag: running ? 'идёт' : clipped ? `с ${dayMon(from)}` : undefined,
        from,
        to,
        partial: running || clipped,
      })
    }
    return out
  }
  const n = Number(mode)
  for (let k = 0; k < WINDOWS[mode]; k++) {
    const to = addDays(dateMax, -k * n)
    if (to < dateMin) break
    const from = maxDate(addDays(to, -(n - 1)), dateMin)
    const short = daysBetween(from, to) < n
    out.push({
      key: `${n}:${to}`,
      label: `${dayMon(from)} – ${dayMon(to)}`,
      sub: k === 0 ? `последние ${n} дней` : `${n} дней`,
      tag: short ? 'неполный' : undefined,
      from,
      to,
      partial: short,
    })
  }
  return out
}

// ----------------------------------------------------------------- lines ----

type Better = 'up' | 'down' | null

interface Line {
  key: string
  label: string
  note?: string
  hint?: string
  value: (c: Column) => number | null
  fmt: (n: number) => string
  better: Better
  /** grows with the length of the period, so only equal periods are compared */
  total: boolean
  /** mark the best period in this row */
  best?: boolean
  /** enough volume behind a rate for it to count as the best one */
  solid?: (c: Column) => boolean
  qual?: boolean
}

function moneyLines(ds: ScreenProps['ds'], hasCrm: boolean, monthly: boolean): Line[] {
  const plan = ds.plan
  const lines: Line[] = [
    {
      key: 'spend',
      label: 'Расход',
      note: monthly && plan.budget > 0 ? `план ${money(plan.budget)}` : undefined,
      value: (c) => c.m.spend,
      fmt: money,
      better: null,
      total: true,
    },
    {
      key: 'leads',
      label: 'Лиды',
      note: monthly && plan.leads > 0 ? `план ${int(plan.leads)}` : undefined,
      value: (c) => c.m.leads,
      fmt: int,
      better: 'up',
      total: true,
      best: true,
    },
    {
      key: 'cpl',
      label: 'Цена лида',
      note: plan.cpl > 0 ? `цель ≤ ${money(plan.cpl)}` : undefined,
      value: (c) => (c.m.leads ? c.m.cpl : null),
      fmt: moneySmart,
      better: 'down',
      total: false,
      best: true,
      solid: (c) => c.m.leads >= 10,
    },
  ]
  if (!hasCrm) return lines
  return [
    ...lines,
    {
      key: 'qual',
      label: 'Квал-лиды',
      note: monthly && plan.qual > 0 ? `план ${int(plan.qual)}` : undefined,
      hint: QUAL_HINT,
      value: (c) => c.m.qual_leads,
      fmt: int,
      better: 'up',
      total: true,
      best: true,
      qual: true,
    },
    {
      key: 'cpql',
      label: 'Цена квала',
      note: plan.cpql > 0 ? `цель ≤ ${money(plan.cpql)}` : undefined,
      value: (c) => (c.m.qual_leads ? c.m.cpql : null),
      fmt: moneySmart,
      better: 'down',
      total: false,
      best: true,
      solid: (c) => (c.m.qual_leads || 0) >= 3,
    },
    {
      key: 'rate',
      label: '% квалификации',
      note: 'квалы / лиды в CRM',
      value: (c) => (c.m.crm_leads ? c.m.qual_rate : null),
      fmt: (n) => pct(n, 1),
      better: 'up',
      total: false,
      best: true,
      solid: (c) => (c.m.crm_leads || 0) >= 20,
    },
    {
      key: 'crm_leads',
      label: 'Лиды в CRM',
      value: (c) => c.m.crm_leads,
      fmt: int,
      better: 'up',
      total: true,
    },
  ]
}

const TRAFFIC: Line[] = [
  { key: 'impressions', label: 'Показы', value: (c) => c.m.impressions, fmt: int, better: null, total: true },
  { key: 'clicks', label: 'Клики по ссылке', value: (c) => c.m.clicks, fmt: int, better: null, total: true },
  {
    key: 'ctr',
    label: 'CTR',
    value: (c) => (c.m.impressions ? c.m.ctr : null),
    fmt: (n) => pct(n),
    better: 'up',
    total: false,
  },
  {
    key: 'cpm',
    label: 'CPM',
    note: 'цена 1000 показов',
    value: (c) => (c.m.impressions ? c.m.cpm : null),
    fmt: moneySmart,
    better: 'down',
    total: false,
  },
  {
    key: 'cpc',
    label: 'CPC',
    note: 'цена клика',
    value: (c) => (c.m.clicks ? c.m.cpc : null),
    fmt: moneySmart,
    better: 'down',
    total: false,
  },
]

/** Index of the best column in a row, or -1 when there is nothing fair to pick from. */
function bestIndex(line: Line, cols: Column[]) {
  if (!line.best || !line.better) return -1
  let best = -1
  let bestV = 0
  let candidates = 0
  cols.forEach((c, i) => {
    const v = line.value(c)
    if (v === null || v === 0) return
    if (line.total && c.p.partial) return
    if (line.solid && !line.solid(c)) return
    candidates++
    if (best === -1 || (line.better === 'up' ? v > bestV : v < bestV)) {
      best = i
      bestV = v
    }
  })
  return candidates >= 2 ? best : -1
}

// --------------------------------------------------------------- screen ----

export default function Compare({ ds, idx, filters, basis, setBasis }: ScreenProps) {
  const [mode, setMode] = useState<Mode>('month')
  const [sel, setSel] = useState(0)
  const [view, setView] = useState<View>('campaigns')
  const detail = useRef<HTMLDivElement>(null)
  const hasCrm = !!ds.crm

  const periods = useMemo(() => buildPeriods(ds.date_min, ds.date_max, mode), [ds, mode])

  const cols = useMemo<Column[]>(
    () =>
      periods.map((p) => {
        const f: Filters = { from: p.from, to: p.to, lang: filters.lang }
        const rows = filterRows(ds, idx, f)
        const crm = filterCrm(ds, idx, f)
        const m = aggregate(rows, crm)
        const funnel = new Map(stageFunnel(ds, idx, f, basis, m.spend, stageLabel).map((r) => [r.stage, r]))
        const camps = new Set<string>()
        const imps = new Map<string, number>()
        for (const r of rows) {
          const ad = idx.adById.get(r.ad_id)
          if (!ad) continue
          if (r.spend > 0) camps.add(ad.campaign_id)
          imps.set(ad.name, (imps.get(ad.name) || 0) + r.impressions)
        }
        const creatives = [...imps].filter(([k, v]) => v > 0 && idx.creativeByKey.has(k)).length
        return {
          p,
          f,
          rows,
          crm,
          m,
          funnel,
          statuses: statusTotals(ds, idx, f),
          lost: lostTotal(ds, idx, f, basis),
          camps: camps.size,
          creatives,
        }
      }),
    [ds, idx, periods, filters.lang, basis],
  )

  // stages anyone in the whole window reached, so every column has the same rows
  const stages = useMemo(
    () => deepStages(ds, idx, { from: ds.date_min, to: ds.date_max, lang: filters.lang }, basis),
    [ds, idx, filters.lang, basis],
  )
  const stageCount = ds.crm?.stage_defs?.length || 1

  // a CRM with current statuses only: one row per status, in the board's order
  const statusRows = useMemo(() => {
    if (!hasStatusSnapshot(ds)) return []
    const b = statusBoard(statusTotals(ds, idx, { from: ds.date_min, to: ds.date_max, lang: filters.lang }), 0)
    return [...b.pipeline.map((r, i) => ({ r, side: false, i, n: b.pipeline.length })), ...b.side.map((r, i) => ({ r, side: true, i, n: 0 }))]
  }, [ds, idx, filters.lang])

  const current = cols[Math.min(sel, cols.length - 1)]
  const openDetail = (i: number, v: View) => {
    setSel(i)
    setView(v)
    requestAnimationFrame(() => detail.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const monthly = mode === 'month'
  const unit = monthly ? 'месяц' : `${mode} дней`
  const span = cols.length + 1

  return (
    <div>
      <Panel className="p-3 sm:p-4">
        <PanelHead
          className="px-2 pb-4 pt-2 sm:px-3"
          title="Срез по периодам"
          sub={`Колонки — периоды, от свежего к старому. Нажмите на период, чтобы ниже открыть его кампании и креативы.`}
          right={
            <Chips<Mode>
              label="Период"
              value={mode}
              onChange={(m) => {
                setMode(m)
                setSel(0)
              }}
              options={[
                { value: 'month', label: 'Месяцы' },
                { value: '14', label: '14 дней' },
                { value: '7', label: '7 дней' },
              ]}
            />
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full min-w-max border-separate border-spacing-0 tabular">
            <thead>
              <tr>
                <th className="sticky left-0 z-20 w-[136px] min-w-[136px] bg-card px-2 pb-3 text-left align-bottom sm:w-[220px] sm:min-w-[220px] sm:px-3">
                  <span className="text-[11.5px] font-bold text-stone">Показатель</span>
                </th>
                {cols.map((c, i) => {
                  const on = i === sel
                  return (
                    <th key={c.p.key} className="min-w-[118px] px-1 pb-3 align-bottom font-normal">
                      <button
                        type="button"
                        onClick={() => setSel(i)}
                        aria-pressed={on}
                        className={`flex w-full flex-col items-end rounded-[18px] px-3 py-2.5 text-right transition-colors ${
                          on
                            ? 'bg-graphite text-white shadow-[0_10px_22px_-14px_rgba(18,18,17,.8)]'
                            : 'bg-soft text-coal ring-1 ring-inset ring-black/[.04] hover:bg-[#e8e7e1]'
                        }`}
                      >
                        <span
                          className={`mb-1 h-[18px] rounded-full px-1.5 text-[10px] font-bold leading-[18px] ${
                            c.p.tag ? (on ? 'bg-white/15 text-white' : 'bg-white text-stone') : 'invisible'
                          }`}
                        >
                          {c.p.tag || '·'}
                        </span>
                        <span
                          className={`whitespace-nowrap font-display font-medium leading-tight ${
                            monthly ? 'text-[19px]' : 'text-[15px]'
                          }`}
                        >
                          {c.p.label}
                        </span>
                        <span className={`text-[11px] font-semibold ${on ? 'text-white/65' : 'text-stone'}`}>
                          {c.p.sub}
                        </span>
                      </button>
                    </th>
                  )
                })}
              </tr>
            </thead>

            <Section title="Деньги и лиды" span={span} first />
            <tbody>
              {moneyLines(ds, hasCrm, monthly).map((l) => (
                <LineRow key={l.key} line={l} cols={cols} sel={sel} />
              ))}
            </tbody>

            {hasCrm && stages.length > 0 && (
              <>
                <Section
                  title="Воронка продаж"
                  hint={STAGE_HINT}
                  sub="квалов дошло до этапа · цена за каждого"
                  span={span}
                  right={
                    <span className="flex items-center gap-1.5">
                      <Chips<DateBasis>
                        size="sm"
                        label="Дата этапа"
                        value={basis}
                        onChange={setBasis}
                        options={[
                          { value: 'lead', label: BASIS_LABEL.lead },
                          { value: 'event', label: BASIS_LABEL.event },
                        ]}
                      />
                      <InfoDot text={BASIS_HINT} />
                    </span>
                  }
                />
                <tbody>
                  {stages.map((d) => (
                    <tr key={d.key} className="group">
                      <LabelCell label={stageLabel(d.key)} />
                      {cols.map((c, i) => {
                        const r = c.funnel.get(d.key)
                        const tone = stageTone(d.depth, stageCount)
                        return (
                          <Td key={c.p.key} on={i === sel}>
                            {r && r.n > 0 ? (
                              <span className="inline-flex items-center gap-1.5">
                                <span
                                  className="inline-grid h-[22px] min-w-[22px] place-items-center rounded-full px-1.5 text-[12px] font-bold"
                                  style={{ background: tone, color: inkOn(tone) }}
                                >
                                  {int(r.n)}
                                </span>
                                <span className="text-[12.5px] font-semibold text-stone">
                                  {r.cost === null ? '' : moneySmart(r.cost)}
                                </span>
                              </span>
                            ) : (
                              <span className="text-[13px] text-pebble">0</span>
                            )}
                          </Td>
                        )
                      })}
                    </tr>
                  ))}
                  <tr className="group">
                    <LabelCell label="Потеряно" note="закрыты без сделки" />
                    {cols.map((c, i) => {
                      const q = c.funnel.get(ds.crm!.stage_defs[0]?.key)?.n || 0
                      return (
                        <Td key={c.p.key} on={i === sel}>
                          {c.lost ? (
                            <>
                              <div className="text-[14.5px] font-semibold" style={{ color: STATUS.bad.fg }}>
                                {int(c.lost)}
                              </div>
                              {q > 0 && (
                                <div className="text-[11px] font-semibold text-stone">{pct((c.lost / q) * 100, 1)} квалов</div>
                              )}
                            </>
                          ) : (
                            <span className="text-[13px] text-pebble">0</span>
                          )}
                        </Td>
                      )
                    })}
                  </tr>
                </tbody>
              </>
            )}

            {statusRows.length > 0 && (
              <>
                <Section
                  title="Статусы лидов"
                  hint={STATUS_HINT}
                  sub="где сейчас лиды, пришедшие в этом периоде · доля от лидов в CRM"
                  span={span}
                />
                <tbody>
                  {statusRows.map(({ r, side, i, n }) => (
                    <tr key={r.status} className="group">
                      <LabelCell label={r.label} note={r.won ? 'цена = расход периода / сделки' : undefined} />
                      {cols.map((c, ci) => {
                        const v = c.statuses.get(r.status) || 0
                        let total = 0
                        for (const x of c.statuses.values()) total += x
                        const tone = statusTone(r, i, n, side)
                        return (
                          <Td key={c.p.key} on={ci === sel}>
                            {v ? (
                              <>
                                <span className="inline-flex items-center gap-1.5">
                                  <span className="h-2 w-2 rounded-full" style={{ background: tone }} />
                                  <span
                                    className="text-[14.5px] font-semibold"
                                    style={{ color: r.lost ? STATUS.bad.fg : C.coal }}
                                  >
                                    {int(v)}
                                  </span>
                                </span>
                                <div className="text-[11px] font-semibold text-stone">
                                  {r.won && c.m.spend ? `${moneySmart(c.m.spend / v)} за сделку` : total ? pct((v / total) * 100, 1) : ''}
                                </div>
                              </>
                            ) : (
                              <span className="text-[13px] text-pebble">0</span>
                            )}
                          </Td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </>
            )}

            <Section title="Трафик" span={span} />
            <tbody>
              {TRAFFIC.map((l) => (
                <LineRow key={l.key} line={l} cols={cols} sel={sel} />
              ))}
            </tbody>

            <Section title="Что работало" span={span} />
            <tbody>
              <OpenRow
                label="Кампаний в работе"
                note="с расходом в периоде"
                cols={cols}
                sel={sel}
                count={(c) => c.camps}
                onOpen={(i) => openDetail(i, 'campaigns')}
              />
              <OpenRow
                label="Креативов с показами"
                cols={cols}
                sel={sel}
                count={(c) => c.creatives}
                onOpen={(i) => openDetail(i, 'creatives')}
              />
            </tbody>
          </table>
        </div>

        <Legend monthly={monthly} />
      </Panel>

      {current && (
        <div ref={detail} className="mt-8 scroll-mt-28">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 px-1">
            <div className="flex items-end gap-3">
              <div>
                <div className="text-[12px] font-semibold text-stone">
                  Что работало · {current.p.sub}
                  {filters.lang !== 'all' && ` · поток ${filters.lang.toUpperCase()}`}
                </div>
                <h2 className="font-display text-[30px] font-medium leading-tight text-coal">{current.p.label}</h2>
              </div>
              <span className="mb-1.5 flex gap-1">
                <StepButton
                  dir="older"
                  disabled={sel >= cols.length - 1}
                  onClick={() => setSel((s) => Math.min(s + 1, cols.length - 1))}
                  label={`Предыдущий ${unit}`}
                />
                <StepButton
                  dir="newer"
                  disabled={sel <= 0}
                  onClick={() => setSel((s) => Math.max(s - 1, 0))}
                  label={`Следующий ${unit}`}
                />
              </span>
            </div>
            <Chips<View>
              onFog
              label="Что показать"
              value={view}
              onChange={setView}
              options={[
                { value: 'campaigns', label: `Кампании · ${current.camps}` },
                { value: 'creatives', label: `Креативы · ${current.creatives}` },
              ]}
            />
          </div>

          <div key={`${current.p.key}-${view}`} className="rise">
            {view === 'campaigns' ? (
              <Campaigns
                ds={ds}
                idx={idx}
                filters={current.f}
                rows={current.rows}
                crmRows={current.crm}
                metrics={current.m}
                basis={basis}
                setBasis={setBasis}
              />
            ) : (
              <Creatives
                ds={ds}
                idx={idx}
                filters={current.f}
                rows={current.rows}
                crmRows={current.crm}
                metrics={current.m}
                basis={basis}
                setBasis={setBasis}
              />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- pieces ----

function Section({
  title,
  span,
  hint,
  sub,
  right,
  first = false,
}: {
  title: string
  span: number
  hint?: string
  sub?: string
  right?: ReactNode
  first?: boolean
}) {
  return (
    <tbody>
      <tr>
        <td colSpan={span} className={`${first ? 'pt-1' : 'pt-7'} pb-2`}>
          {/* sticky inside the full-width cell: the title stays put while the periods scroll */}
          <div className="sticky left-0 flex w-max max-w-[calc(100vw-4rem)] flex-wrap items-center gap-x-3 gap-y-2 px-2 sm:px-3">
            <span className="flex items-center gap-1.5 font-display text-[17px] font-medium text-coal">
              {title}
              {hint && <InfoDot text={hint} />}
            </span>
            {right}
            {sub && <span className="text-[12px] font-medium text-stone">{sub}</span>}
          </div>
        </td>
      </tr>
    </tbody>
  )
}

function LabelCell({ label, note, hint, qual = false }: { label: string; note?: string; hint?: string; qual?: boolean }) {
  return (
    <td className="sticky left-0 z-10 border-b border-hair bg-card px-2 py-2.5 transition-colors group-hover:bg-[#f7f6f2] sm:px-3">
      <div className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight text-coal">
        {qual && (
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ background: M.qual.c, boxShadow: `inset 0 0 0 1px ${C.signalDeep}` }}
          />
        )}
        <span className="min-w-0">{label}</span>
        {hint && <InfoDot text={hint} />}
      </div>
      {note && <div className="mt-0.5 text-[11px] font-medium leading-tight text-stone">{note}</div>}
    </td>
  )
}

/** A value cell; the selected period's column is shaded with an inset layer so row hover still shows through. */
function Td({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <td
      className="border-b border-hair bg-card px-3 py-2.5 text-right align-middle transition-colors group-hover:bg-[#f7f6f2]"
      style={on ? { boxShadow: 'inset 0 0 0 999px rgba(46, 46, 44, 0.045)' } : undefined}
    >
      {children}
    </td>
  )
}

function LineRow({ line, cols, sel }: { line: Line; cols: Column[]; sel: number }) {
  const best = bestIndex(line, cols)
  return (
    <tr className="group">
      <LabelCell label={line.label} note={line.note} hint={line.hint} qual={line.qual} />
      {cols.map((c, i) => {
        const v = line.value(c)
        const prev = cols[i + 1]
        const pv = prev ? line.value(prev) : null
        const comparable = !!prev && !(line.total && (c.p.partial || prev.p.partial))
        return (
          <Td key={c.p.key} on={i === sel}>
            {v === null ? (
              <span className="text-[13px] text-pebble">—</span>
            ) : (
              <>
                <span
                  className={`inline-block text-[14.5px] font-semibold text-coal ${
                    i === best ? '-mr-1.5 rounded-full px-1.5' : ''
                  }`}
                  style={
                    i === best
                      ? { background: M.qual.soft, boxShadow: `inset 0 0 0 1px ${C.signalDeep}55` }
                      : undefined
                  }
                  title={i === best ? 'Лучший период по этому показателю' : undefined}
                >
                  {line.fmt(v)}
                </span>
                <Delta cur={v} prev={comparable ? pv : null} better={line.better} />
              </>
            )}
          </Td>
        )
      })}
    </tr>
  )
}

function Delta({ cur, prev, better }: { cur: number; prev: number | null; better: Better }) {
  if (prev === null || !prev) return <div className="h-4" />
  const d = ((cur - prev) / Math.abs(prev)) * 100
  const flat = Math.abs(d) < 0.5
  const good = better === null || flat ? null : better === 'up' ? d > 0 : d < 0
  const color = good === null ? C.pebble : good ? STATUS.good.fg : STATUS.bad.fg
  const abs = Math.abs(d)
  const txt = flat ? '0%' : `${d > 0 ? '+' : '−'}${abs < 10 ? num1(abs) : int(abs)}%`
  return (
    <div className="flex h-4 items-center justify-end gap-0.5 text-[11px] font-bold" style={{ color }}>
      {!flat && (
        <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden className={d > 0 ? '' : 'rotate-180'}>
          <path d="M4 1 7 6H1z" fill="currentColor" />
        </svg>
      )}
      {txt}
    </div>
  )
}

function OpenRow({
  label,
  note,
  cols,
  sel,
  count,
  onOpen,
}: {
  label: string
  note?: string
  cols: Column[]
  sel: number
  count: (c: Column) => number
  onOpen: (i: number) => void
}) {
  return (
    <tr className="group">
      <LabelCell label={label} note={note} />
      {cols.map((c, i) => {
        const n = count(c)
        return (
          <Td key={c.p.key} on={i === sel}>
            {n ? (
              <button
                type="button"
                onClick={() => onOpen(i)}
                className="group/open inline-flex items-center gap-1.5 rounded-full bg-soft py-1 pl-3 pr-1 text-[13.5px] font-semibold text-coal
                           ring-1 ring-inset ring-black/[.04] transition-colors hover:bg-graphite hover:text-white"
              >
                {int(n)}
                <span className="grid h-6 w-6 place-items-center rounded-full bg-white text-coal transition-colors group-hover/open:bg-white/15 group-hover/open:text-white">
                  <Icon name="arrow" size={11} stroke={2.2} />
                </span>
              </button>
            ) : (
              <span className="text-[13px] text-pebble">0</span>
            )}
          </Td>
        )
      })}
    </tr>
  )
}

function StepButton({
  dir,
  disabled,
  onClick,
  label,
}: {
  dir: 'older' | 'newer'
  disabled: boolean
  onClick: () => void
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="grid h-9 w-9 place-items-center rounded-full bg-paper text-coal shadow-[0_4px_12px_-8px_rgba(18,18,17,.35)]
                 transition-colors hover:bg-graphite hover:text-white disabled:pointer-events-none disabled:opacity-35"
    >
      <Icon name="chevron" size={15} stroke={2.2} className={dir === 'older' ? 'rotate-180' : ''} />
    </button>
  )
}

function Legend({ monthly }: { monthly: boolean }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 px-2 text-[12px] font-medium text-stone sm:px-3">
      <span className="flex items-center gap-1.5">
        <span
          className="inline-block rounded-full px-1.5 text-[12px] font-semibold text-coal"
          style={{ background: M.qual.soft, boxShadow: `inset 0 0 0 1px ${C.signalDeep}55` }}
        >
          $00
        </span>
        лучший период в строке
      </span>
      <span className="flex items-center gap-1.5">
        <span className="font-bold" style={{ color: STATUS.good.fg }}>
          ▲ 12%
        </span>
        <span className="font-bold" style={{ color: STATUS.bad.fg }}>
          ▼ 8%
        </span>
        изменение к периоду правее
      </span>
      <span>
        {monthly
          ? 'У неполного месяца сравниваются только цены и доли: суммы за разное число дней не сравнить.'
          : 'У неполного периода сравниваются только цены и доли.'}
      </span>
    </div>
  )
}
