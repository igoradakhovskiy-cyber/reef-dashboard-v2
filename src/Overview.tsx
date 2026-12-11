import { useState } from 'react'
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { Dataset, Metrics } from './types'
import { LANGS } from './types'
import {
  dailySeries,
  hasStageHistory,
  hasStatusSnapshot,
  splitByLang,
  stageFunnel,
  statusBoard,
  statusTotals,
  type DateBasis,
} from './lib/data'
import { compact, dateHuman, dateShort, int, money, moneySmart, pct } from './lib/format'
import {
  BASIS_HINT,
  BASIS_LABEL,
  LANG_LABEL,
  QUAL_HINT,
  STAGE_HINT,
  STATUS_HINT,
  WHATSAPP_HINT,
  WHATSAPP_ID,
  stageLabel,
} from './config'
import { C, M, WA_COLOR, inkOn, langColor, stageTone, statusTone, tint } from './theme'
import { Chips, Dash, Empty, Icon, InfoDot, Panel, PanelHead, Status } from './ui'
import { monthToDate, type ScreenProps, type TabId } from './Shell'

export default function Overview(props: ScreenProps & { goTo: (t: TabId) => void }) {
  const { ds } = props
  // One language in the account: a «streams» table would hold a single 100% row,
  // so the deal path takes its place next to the ad funnel.
  const multi = new Set(ds.campaigns.map((c) => c.lang)).size > 1
  const pathSpan = multi ? 'xl:col-span-12' : 'xl:col-span-7'
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <Dynamics {...props} className={hasPlan(ds) ? 'xl:col-span-8' : 'xl:col-span-12'} />
      {hasPlan(ds) && <PlanCard ds={ds} className="xl:col-span-4" />}
      {hasStageHistory(ds) && <DealPath {...props} className={pathSpan} />}
      {hasStatusSnapshot(ds) && <StatusPath {...props} className={pathSpan} />}
      <AdFunnel metrics={props.metrics} className="xl:col-span-5" />
      {multi && <Streams {...props} className="xl:col-span-7" />}
      {ds.crm && <DataQuality ds={ds} className="xl:col-span-12" />}
    </div>
  )
}

// ------------------------------------------------------------- dynamics ----

type Series = 'spend' | 'cpl' | 'ctr'

function ChartTip({ active, payload, label, rows }: any) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="rounded-2xl bg-graphite px-3.5 py-2.5 text-xs text-white shadow-[0_16px_36px_-14px_rgba(0,0,0,.6)]">
      <div className="mb-1 font-bold text-white/70">{dateHuman(label)}</div>
      {rows.map((r: any) => (
        <div key={r.key} className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-white/75">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />
            {r.label}
          </span>
          <span className="tabular font-bold">{r.fmt(p[r.key])}</span>
        </div>
      ))}
    </div>
  )
}

function Dynamics({ rows, ds, className = '' }: ScreenProps & { className?: string }) {
  const [series, setSeries] = useState<Series>('spend')
  const data = dailySeries(rows)
  const axis = { stroke: C.stone, fontSize: 11.5, tickLine: false, axisLine: false }

  const legend: { c: string; l: string; dash?: boolean }[] =
    series === 'spend'
      ? [
          { c: M.spend.c, l: 'Расход' },
          { c: M.leads.c, l: 'Лиды' },
        ]
      : series === 'cpl'
        ? [
            { c: M.cpl.c, l: 'Цена лида по дням' },
            ...(ds.plan.cpl > 0 ? [{ c: C.ember, l: `цель ${money(ds.plan.cpl)}`, dash: true }] : []),
          ]
        : [{ c: M.ctr.c, l: 'CTR по дням' }]

  return (
    <Panel className={`p-5 sm:p-6 ${className}`}>
      <PanelHead
        title="Динамика по дням"
        sub={
          <span className="inline-flex flex-wrap items-center gap-x-4 gap-y-1">
            {legend.map((x) => (
              <span key={x.l} className="inline-flex items-center gap-1.5 font-semibold text-coal">
                {x.dash ? (
                  <span className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: x.c }} />
                ) : (
                  <span className="h-3 w-3 rounded-full" style={{ background: x.c }} />
                )}
                {x.l}
              </span>
            ))}
          </span>
        }
        right={
          <Chips
            size="sm"
            label="Показатель"
            value={series}
            onChange={setSeries}
            options={[
              { value: 'spend', label: 'Расход и лиды' },
              { value: 'cpl', label: 'Цена лида' },
              { value: 'ctr', label: 'CTR' },
            ]}
          />
        }
      />

      <div className="-ml-2 mt-5">
        {data.length === 0 ? (
          <Empty>За выбранный период нет показов. Расширьте период или выберите другой поток.</Empty>
        ) : (
          <ResponsiveContainer width="100%" height={290}>
            <ComposedChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="v2Spend" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={M.spend.c} stopOpacity={0.16} />
                  <stop offset="100%" stopColor={M.spend.c} stopOpacity={0.01} />
                </linearGradient>
                <pattern id="v2Cpl" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="6" stroke={C.graphite} strokeOpacity={0.16} strokeWidth={1.6} />
                </pattern>
                <linearGradient id="v2Ctr" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C.olive} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={C.olive} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={C.hair} vertical={false} />
              <XAxis dataKey="date" tickFormatter={dateShort} {...axis} minTickGap={18} />

              {series === 'spend' && (
                <>
                  <YAxis yAxisId="l" tickFormatter={(v) => '$' + compact(v)} {...axis} width={48} />
                  <YAxis yAxisId="r" orientation="right" tickFormatter={compact} {...axis} width={30} />
                  <Tooltip
                    cursor={{ stroke: C.coal, strokeDasharray: '3 4' }}
                    content={
                      <ChartTip
                        rows={[
                          { key: 'spend', label: 'Расход', color: M.spend.c, fmt: money },
                          { key: 'leads', label: 'Лиды', color: M.leads.c, fmt: int },
                        ]}
                      />
                    }
                  />
                  <Bar yAxisId="r" dataKey="leads" fill={M.leads.c} fillOpacity={0.8} radius={[4, 4, 0, 0]} maxBarSize={8} isAnimationActive={false} />
                  <Area
                    yAxisId="l"
                    type="monotone"
                    dataKey="spend"
                    stroke={M.spend.c}
                    strokeWidth={2.5}
                    fill="url(#v2Spend)"
                    isAnimationActive={false}
                  />
                </>
              )}

              {series === 'cpl' && (
                <>
                  <YAxis tickFormatter={(v) => '$' + compact(v)} {...axis} width={44} />
                  <Tooltip
                    cursor={{ stroke: C.coal, strokeDasharray: '3 4' }}
                    content={<ChartTip rows={[{ key: 'cpl', label: 'CPL', color: M.cpl.c, fmt: moneySmart }]} />}
                  />
                  <Area
                    type="monotone"
                    dataKey="cpl"
                    stroke={M.cpl.c}
                    strokeWidth={2.5}
                    fill="url(#v2Cpl)"
                    dot={false}
                    isAnimationActive={false}
                  />
                  {ds.plan.cpl > 0 && (
                    <ReferenceLine y={ds.plan.cpl} stroke={C.ember} strokeDasharray="6 5" strokeWidth={2} />
                  )}
                </>
              )}

              {series === 'ctr' && (
                <>
                  <YAxis tickFormatter={(v) => v.toFixed(1) + '%'} {...axis} width={44} />
                  <Tooltip
                    cursor={{ stroke: C.coal, strokeDasharray: '3 4' }}
                    content={<ChartTip rows={[{ key: 'ctr', label: 'CTR', color: M.ctr.c, fmt: (v: number) => pct(v) }]} />}
                  />
                  <Area
                    type="monotone"
                    dataKey="ctr"
                    stroke={C.graphite}
                    strokeWidth={2.5}
                    fill="url(#v2Ctr)"
                    dot={false}
                    isAnimationActive={false}
                  />
                </>
              )}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </Panel>
  )
}

// ------------------------------------------------------------ plan card ----

/** A dataset without any monthly target (all zeros) gets no «План месяца» card. */
const hasPlan = (ds: Dataset) => Object.values(ds.plan).some((v) => v > 0)

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']

function PlanCard({ ds, className = '' }: { ds: Dataset; className?: string }) {
  const month = monthToDate(ds)
  const [y, mo] = ds.date_max.split('-')
  const hasCrm = month.qual_leads !== null
  const rows = [
    { label: 'Расход', v: month.spend, t: ds.plan.budget, fmt: money, color: M.spend.c },
    { label: 'Лиды', v: month.leads, t: ds.plan.leads, fmt: int, color: M.leads.c },
    ...(hasCrm ? [{ label: 'Квал-лиды', v: month.qual_leads || 0, t: ds.plan.qual, fmt: int, color: M.qual.c }] : []),
  ].filter((r) => r.t > 0)
  const targets = [
    { label: 'Цена лида', v: month.leads ? month.cpl : null, t: ds.plan.cpl, color: M.cpl.c },
    ...(hasCrm ? [{ label: 'Цена квала', v: month.qual_leads ? month.cpql : null, t: ds.plan.cpql, color: M.cpql.c }] : []),
  ].filter((t) => t.t > 0)

  return (
    <Panel className={`flex flex-col p-5 sm:p-6 ${className}`}>
      <PanelHead title="План месяца" sub={`${MONTHS[Number(mo) - 1]} ${y} · все потоки, фильтр периода не влияет`} />
      <div className="mt-5 space-y-4">
        {rows.map((r) => {
          const p = r.t > 0 ? (r.v / r.t) * 100 : 0
          return (
            <div key={r.label}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex items-center gap-2 text-[13px] font-bold text-coal">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />
                  {r.label}
                </span>
                <span className="text-[13px] font-medium tabular text-stone">
                  <span className="font-display text-[22px] font-medium text-coal">{r.fmt(r.v)}</span> из {r.fmt(r.t)}
                </span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <div className="hatch h-3 flex-1 overflow-hidden rounded-full">
                  <div
                    className="h-full rounded-full transition-[width] duration-700"
                    style={{ width: `${Math.min(100, p)}%`, background: r.color }}
                  />
                </div>
                <span className="w-14 text-right text-[12.5px] font-bold tabular text-coal">{pct(p, 1)}</span>
              </div>
            </div>
          )
        })}
      </div>

      <div className="mt-auto grid grid-cols-2 gap-2.5 pt-5">
        {targets.map((t) => {
          const ok = t.v !== null && t.v <= t.t
          return (
            <div key={t.label} className="rounded-2xl bg-soft px-3.5 py-3">
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-stone">
                <span className="h-2 w-2 rounded-full" style={{ background: t.color }} />
                {t.label}
              </div>
              <div className="mt-1 font-display text-[24px] font-medium tabular text-coal">
                {t.v === null ? '—' : moneySmart(t.v)}
              </div>
              <div className="mt-1.5">
                {t.v === null ? (
                  <span className="text-[11.5px] font-semibold text-stone">цель ≤ {money(t.t)}</span>
                ) : (
                  <Status ok={ok} size="sm">
                    {ok ? 'в цели' : 'выше цели'} {money(t.t)}
                  </Status>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </Panel>
  )
}

// ------------------------------------------------------------ deal path ----

/**
 * The signature of the redesign: the deal's path as the timeline from the
 * reference — a track warming from the qual's green to gold, a coloured station
 * per stage, and one signal node at the deepest stage reached this period. Only
 * reached stages get a station: an empty one would read as "measured, zero".
 */
function DealPath({
  ds,
  idx,
  filters,
  metrics,
  basis,
  setBasis,
  goTo,
  className = '',
}: ScreenProps & { goTo: (t: TabId) => void; className?: string }) {
  const funnel = stageFunnel(ds, idx, filters, basis, metrics.spend, stageLabel)
  const total = funnel.length
  const stops = funnel.filter((r) => r.depth === 0 || r.n > 0)
  const last = stops.length - 1

  return (
    <Panel className={`p-5 sm:p-6 ${className}`}>
      <PanelHead
        title="Путь сделки"
        hint={STAGE_HINT}
        sub={`Сколько квал-лидов дошло до каждого этапа и во что обошёлся каждый · ${BASIS_LABEL[basis]}`}
        right={
          <div className="flex flex-wrap items-center gap-2">
            <InfoDot text={BASIS_HINT} />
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
            <button
              onClick={() => goTo('deals')}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-signal pl-3.5 pr-3 text-[12px] font-bold text-coal transition-colors hover:bg-[#d4e22a]"
            >
              Вся воронка <Icon name="arrow" size={14} stroke={2.2} />
            </button>
          </div>
        }
      />

      {stops.length === 0 || !stops[0].n ? (
        <Empty>За период нет квал-лидов — путь сделки появится с первым квалом.</Empty>
      ) : (
        <div className="-mx-2 mt-6 overflow-x-auto px-2 pb-2">
          <div
            className="relative grid"
            style={{
              gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))`,
              // labels wrap inside their column; below this width the track scrolls instead
              minWidth: stops.length * 108,
            }}
          >
            {/* the track, centre to centre */}
            <div
              className="absolute top-[21px] h-[3px] rounded-full"
              style={{
                left: `calc(${50 / stops.length}%)`,
                right: `calc(${50 / stops.length}%)`,
                background: `linear-gradient(90deg, ${stageTone(0, total)}, ${stageTone(total - 1, total)})`,
              }}
            />
            {stops.map((s, i) => {
              const deepest = i === last && last > 0
              const tone = stageTone(s.depth, total)
              return (
                <button
                  key={s.stage}
                  onClick={() => goTo('deals')}
                  className="group relative flex flex-col items-center text-center"
                  title={`${s.label} · открыть воронку`}
                >
                  <span className="grid h-11 place-items-center">
                    {deepest ? (
                      <span className="signal-pulse grid h-11 w-11 place-items-center rounded-full bg-signal text-coal ring-[3px] ring-white">
                        <Icon name="deals" size={19} stroke={2} />
                      </span>
                    ) : (
                      <span
                        className="h-[18px] w-[18px] rounded-full ring-[4px] ring-white transition-transform group-hover:scale-125"
                        style={{ background: tone }}
                      />
                    )}
                  </span>
                  <span className="h-3 w-px bg-black/15" />
                  <span className="flex min-h-[32px] items-start px-1.5 text-[12px] font-semibold leading-[1.25] text-stone group-hover:text-coal">
                    {s.label}
                  </span>
                  <span className="mt-1 font-display text-[32px] font-medium leading-none tabular text-coal">{int(s.n)}</span>
                  <span
                    className="mt-2 rounded-full px-2 py-0.5 text-[12px] font-bold tabular text-coal"
                    style={{ background: tint(tone, 0.16) }}
                  >
                    {s.cost === null ? '—' : moneySmart(s.cost)}
                  </span>
                  <span className="mt-1 text-[11.5px] font-semibold tabular text-stone">
                    {s.conv === null ? 'за квал' : `${pct(s.conv, 1)} из пред.`}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </Panel>
  )
}

// ------------------------------------------- current statuses (snapshot) ----

/**
 * The overview's view of a CRM that keeps only current statuses: one bar split
 * by status, pipeline first, then the leads that stopped. Deal path's place,
 * without claiming a «reached the stage» the data cannot back.
 */
function StatusPath({
  ds,
  idx,
  filters,
  metrics,
  goTo,
  className = '',
}: ScreenProps & { goTo: (t: TabId) => void; className?: string }) {
  const board = statusBoard(statusTotals(ds, idx, filters), metrics.spend)
  const n = board.pipeline.length
  const segs = [
    ...board.pipeline.map((r, i) => ({ r, tone: statusTone(r, i, n, false) })),
    ...board.side.map((r, i) => ({ r, tone: statusTone(r, i, 0, true) })),
  ].filter((s) => s.r.n > 0)
  const won = board.pipeline.find((r) => r.won)

  return (
    <Panel className={`p-5 sm:p-6 ${className}`}>
      <PanelHead
        title="Где сейчас лиды"
        hint={STATUS_HINT}
        sub={`Текущий статус лидов периода в CRM · ${int(board.total)} лидов`}
        right={
          <div className="flex flex-wrap items-center gap-2">
            {won && won.n > 0 && (
              <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-soft px-3 text-[12px] font-semibold text-coal">
                {int(won.n)} {won.n === 1 ? 'сделка' : won.n < 5 ? 'сделки' : 'сделок'} · {moneySmart(won.cost!)} за сделку
              </span>
            )}
            <button
              onClick={() => goTo('deals')}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-signal pl-3.5 pr-3 text-[12px] font-bold text-coal transition-colors hover:bg-[#d4e22a]"
            >
              Все статусы <Icon name="arrow" size={14} stroke={2.2} />
            </button>
          </div>
        }
      />
      {board.total === 0 ? (
        <Empty>За период в CRM нет лидов со статусом.</Empty>
      ) : (
        <>
          <div className="mt-5 flex h-11 gap-[3px] overflow-hidden rounded-full">
            {segs.map(({ r, tone }) => (
              <button
                key={r.status}
                onClick={() => goTo('deals')}
                title={`${r.label}: ${int(r.n)} · ${pct(r.share, 1)}`}
                className="grid min-w-[6px] place-items-center text-[12px] font-bold tabular transition-opacity hover:opacity-85"
                style={{ width: `${r.share}%`, background: tone, color: inkOn(tone) }}
              >
                {r.share >= 5 ? int(r.n) : ''}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
            {segs.map(({ r, tone }) => (
              <span key={r.status} className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-stone">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: tone }} />
                <span className="font-semibold text-coal">{r.label}</span>
                <span className="tabular">
                  {int(r.n)} · {pct(r.share, 1)}
                </span>
              </span>
            ))}
          </div>
        </>
      )}
    </Panel>
  )
}

// ------------------------------------------------------------ ad funnel ----

function AdFunnel({ metrics: m, className = '' }: { metrics: Metrics; className?: string }) {
  const hasCrm = m.qual_leads !== null
  const stages = [
    { label: 'Показы', value: m.impressions, fill: M.impressions.c },
    { label: 'Клики', value: m.clicks, fill: M.clicks.c },
    { label: 'Лиды', value: m.leads, fill: M.leads.c },
    ...(hasCrm ? [{ label: 'Квал-лиды', value: m.qual_leads!, fill: M.qual.c, hint: QUAL_HINT }] : []),
  ] as { label: string; value: number; fill: string; hint?: string }[]
  const convs = [
    { label: 'CTR', value: m.impressions ? (m.clicks / m.impressions) * 100 : 0 },
    { label: 'клик → лид', value: m.clicks ? (m.leads / m.clicks) * 100 : 0 },
    // against CRM leads, not Meta leads — the base the CRM actually saw
    { label: 'лид → квал', value: m.qual_rate || 0 },
  ]
  const max = m.impressions || 1

  return (
    <Panel className={`p-5 sm:p-6 ${className}`}>
      <PanelHead title="Воронка рекламы" sub="Показы → клики → лиды → квал-лиды" />
      <div className="mt-5">
        {stages.map((s, i) => {
          // log scale so clicks and leads stay visible next to the impressions
          const w = Math.max(10, (Math.log10(s.value + 1) / Math.log10(max + 1)) * 100)
          return (
            <div key={s.label}>
              <div className="flex items-center gap-3">
                <span className="flex w-[96px] shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] font-bold text-coal">
                  {s.label}
                  {s.hint && <InfoDot text={s.hint} />}
                </span>
                <div className="h-9 flex-1">
                  <div
                    className="flex h-full items-center justify-end rounded-full pr-3 transition-[width] duration-700"
                    style={{
                      width: `${w}%`,
                      background: s.fill,
                      boxShadow: s.fill === C.signal ? `inset 0 0 0 1px ${C.signalDeep}` : undefined,
                    }}
                  >
                    <span className="font-display text-[17px] font-medium tabular" style={{ color: inkOn(s.fill) }}>
                      {int(s.value)}
                    </span>
                  </div>
                </div>
              </div>
              {i < stages.length - 1 && (
                <div className="ml-[108px] flex items-center gap-2 py-1.5 text-[12px] font-semibold text-stone">
                  <span className="h-3 w-px bg-black/15" />
                  {convs[i].label} <span className="tabular font-bold text-coal">{pct(convs[i].value)}</span>
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <Mini label="CPM" value={moneySmart(m.cpm)} />
        <Mini label="CPC" value={moneySmart(m.cpc)} />
      </div>
    </Panel>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between rounded-2xl bg-soft px-4 py-3">
      <span className="text-[12.5px] font-bold text-stone">{label}</span>
      <span className="font-display text-[20px] font-medium tabular text-coal">{value}</span>
    </div>
  )
}

// -------------------------------------------------------------- streams ----

function Streams({ ds, rows, idx, metrics, crmRows, className = '' }: ScreenProps & { className?: string }) {
  const split = splitByLang(rows, idx, crmRows)
  // the account's own languages, not a fixed EN / DE / RU
  const langs = LANGS.filter((l) => ds.campaigns.some((c) => c.lang === l))
  const totalSpend = metrics.spend || 1
  const hasCrm = !!crmRows
  // WhatsApp quals have no campaign, hence no language — without their own row the
  // stream quals would not add up to the total.
  const waQual = (crmRows || []).reduce((s, r) => s + (r.campaign_id === WHATSAPP_ID ? r.qual : 0), 0)
  const th = 'px-2 py-2.5 text-right'
  const td = 'px-2 py-3 text-right tabular'

  return (
    <Panel className={`p-5 sm:p-6 ${className}`}>
      <PanelHead title={`Потоки ${langs.map((l) => LANG_LABEL[l]).join(' / ')}`} sub="Разбивка по языку кампаний" />

      <div className="mt-5 flex h-3.5 w-full gap-1">
        {split.map((s) => (
          <div
            key={s.lang}
            className="h-full rounded-full"
            style={{ width: `${(s.metrics.spend / totalSpend) * 100}%`, background: langColor(s.lang) }}
            title={`${LANG_LABEL[s.lang]} · ${pct((s.metrics.spend / totalSpend) * 100, 1)} расхода`}
          />
        ))}
      </div>

      <div className="-mx-1 mt-4 overflow-x-auto">
        <table className="tbl w-full min-w-[540px] text-[13.5px]">
          <thead>
            <tr>
              <th className="py-2.5 pl-3 text-left">Поток</th>
              <th className={th}>Расход</th>
              <th className={th}>Доля</th>
              <th className={th}>Лиды</th>
              <th className={th}>CPL</th>
              {hasCrm && <th className={th}>Квалы</th>}
              {hasCrm && <th className={th}>CPQL</th>}
              <th className={`${th} pr-3`}>CTR</th>
            </tr>
          </thead>
          <tbody>
            {split.map((s) => (
              <tr key={s.lang}>
                <td className="py-3 pl-3">
                  <span className="inline-flex items-center gap-2.5 font-bold text-coal">
                    <span className="h-3 w-3 rounded-full" style={{ background: langColor(s.lang) }} />
                    {LANG_LABEL[s.lang]}
                  </span>
                </td>
                <td className={`${td} font-bold text-coal`}>{money(s.metrics.spend)}</td>
                <td className={`${td} font-medium text-stone`}>{pct((s.metrics.spend / totalSpend) * 100, 1)}</td>
                <td className={`${td} font-semibold text-coal`}>{int(s.metrics.leads)}</td>
                <td className={`${td} font-semibold text-coal`}>{moneySmart(s.metrics.cpl)}</td>
                {hasCrm && (
                  <td className={`${td} font-bold`} style={{ color: s.metrics.qual_leads ? M.qual.ink : C.pebble }}>
                    {int(s.metrics.qual_leads || 0)}
                  </td>
                )}
                {hasCrm && (
                  <td className={`${td} font-bold text-coal`}>{s.metrics.qual_leads ? moneySmart(s.metrics.cpql!) : <Dash />}</td>
                )}
                <td className={`${td} pr-3 font-medium text-stone`}>{pct(s.metrics.ctr)}</td>
              </tr>
            ))}
            {hasCrm && waQual > 0 && (
              <tr>
                <td className="py-3 pl-3">
                  <span className="inline-flex items-center gap-2.5 font-bold text-coal">
                    <span className="h-3 w-3 rounded-full" style={{ background: WA_COLOR }} />
                    WhatsApp
                    <InfoDot text={WHATSAPP_HINT} />
                  </span>
                </td>
                <td className={td}><Dash /></td>
                <td className={td}><Dash /></td>
                <td className={td}><Dash /></td>
                <td className={td}><Dash /></td>
                <td className={`${td} font-bold`} style={{ color: M.qual.ink }}>{int(waQual)}</td>
                <td className={td}><Dash /></td>
                <td className={`${td} pr-3`}><Dash /></td>
              </tr>
            )}
            {split.length === 0 && (
              <tr>
                <td colSpan={hasCrm ? 8 : 6} className="py-6 text-center font-medium text-stone">
                  За период нет расхода ни в одном потоке
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

// --------------------------------------------------------- data quality ----

/**
 * How well the CRM joins the ads. Always over the whole window, not the selected
 * period: it answers "can I trust these numbers?", not "how did last week go?".
 */
function DataQuality({ ds, className = '' }: { ds: Dataset; className?: string }) {
  const [open, setOpen] = useState(false)
  const c = ds.crm!
  const metaLeads = ds.daily.reduce((s, r) => s + r.leads, 0)
  const rate = metaLeads ? (c.rows_matched / metaLeads) * 100 : 0
  const u = c.unmatched
  const skipped = u.macro + u.unknown_campaign + u.unknown_ad + u.no_utm

  const reasons = [
    {
      label: 'кампания вне периода дашборда',
      n: u.unknown_campaign,
      note: 'лиды со старых флайтов — их расход в окно не входит, поэтому в CPQL они не считаются',
    },
    { label: 'UTM не подставился', n: u.macro, note: 'в CRM пришло буквально {{campaign.name}} — Meta не раскрыла макрос' },
    { label: 'объявления уже нет в кабинете', n: u.unknown_ad, note: 'лид засчитан кампании, но в галерее креативов не показан' },
    { label: 'без UTM', n: u.no_utm, note: 'заявка пришла не из рекламы' },
  ].filter((r) => r.n > 0)

  const hu = c.hist_unmatched
  const histReasons = [
    {
      label: 'квал через WhatsApp, без UTM',
      n: hu?.no_utm || 0,
      note: 'пришёл с рекламы и написал в WhatsApp с сайта — засчитан в квалы и CPQL отдельной строкой «WhatsApp», к кампании и креативу не привязан',
    },
    { label: 'кампания вне периода дашборда', n: hu?.unknown_campaign || 0, note: 'квал со старого флайта, его расход в окно не входит' },
    { label: 'UTM не подставился', n: hu?.macro || 0, note: 'в CRM пришёл нераскрытый макрос' },
    { label: 'объявления уже нет в кабинете', n: hu?.unknown_ad || 0, note: 'квал засчитан кампании, но не виден в воронке креатива' },
    {
      label: 'квал есть, а лида в client_data нет',
      n: hu?.qual_only_in_history || 0,
      note: 'лист квалов опередил лист лидов — квал посчитан, % квалификации чуть занижен',
    },
    {
      label: 'в ячейке этапа не дата',
      n: hu?.bad_stage_date || 0,
      note: 'этап не засчитан; сделка учтена по последнему этапу с нормальной датой',
    },
  ].filter((r) => r.n > 0)

  const tone = rate >= 80 ? C.moss : rate >= 50 ? C.warn : C.ember

  return (
    <Panel className={`px-5 py-4 sm:px-6 ${className}`}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13.5px] font-medium text-stone">
          <span className="h-3 w-3 rounded-full" style={{ background: tone }} />
          <span className="font-bold text-coal">Качество данных:</span> CRM сопоставлена с рекламой —
          <span className="tabular font-bold text-coal">
            {int(c.rows_matched)} из {int(metaLeads)}
          </span>
          лидов Meta
          <span className="rounded-full px-2 py-0.5 text-[12px] font-bold tabular text-white" style={{ background: tone }}>
            {Math.round(rate)}%
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-[12.5px] font-semibold text-stone">
          {skipped > 0 && <span className="hidden sm:inline">{int(skipped)} не сопоставлено</span>}
          <span
            className="grid h-8 w-8 place-items-center rounded-full bg-soft transition-transform"
            style={{ transform: open ? 'rotate(90deg)' : 'none' }}
          >
            <Icon name="chevron" size={15} stroke={2.2} />
          </span>
        </span>
      </button>

      {open && (
        <div className="rise mt-4 grid gap-6 border-t border-hair pt-4 text-[12.5px] lg:grid-cols-2">
          <div className="space-y-2.5">
            <div className="font-bold text-coal">Лиды — лист «{c.tab}»</div>
            {reasons.map((r) => (
              <Reason key={r.label} {...r} />
            ))}
            <p className="pt-1 text-stone">
              Разрыв в {int(Math.max(0, metaLeads - c.rows_matched))} лид(ов) — в основном кампании, которые ведут в
              другую воронку и в эту выгрузку CRM не попадают. Строк на листе: {int(c.rows_total)}, из них в периоде{' '}
              {int(c.rows_in_window)}.
            </p>
          </div>
          {c.stages?.length > 0 && (
            <div className="space-y-2.5">
              <div className="font-bold text-coal">Квалы и воронка — лист «{c.hist_tab}»</div>
              <p className="text-stone">
                <span className="tabular font-bold text-coal">{int(c.hist_rows_matched)}</span> из{' '}
                <span className="tabular">{int(c.hist_rows_in_window)}</span> квалов в периоде сопоставлено с рекламой
                по UTM{c.qual_whatsapp ? `, ещё ${int(c.qual_whatsapp)} — через WhatsApp` : ''} (всего на листе{' '}
                {int(c.hist_rows_total)}).
              </p>
              {histReasons.map((r) => (
                <Reason key={r.label} {...r} />
              ))}
            </div>
          )}
        </div>
      )}
    </Panel>
  )
}

function Reason({ label, n, note }: { label: string; n: number; note: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="w-10 shrink-0 text-right font-display text-[17px] font-medium leading-none tabular text-coal">{int(n)}</span>
      <span className="text-stone">
        <span className="font-semibold text-coal">{label}</span> — {note}
      </span>
    </div>
  )
}
