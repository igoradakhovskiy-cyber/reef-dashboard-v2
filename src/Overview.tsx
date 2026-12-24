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
import { compact, dateHuman, dateShort, int, money, moneySmart, pct, plural } from './lib/format'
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
import { Btn, ChartTip, Chips, Collapse, Dash, Empty, HexBlock, Icon, InfoDot, Kv, Meter, Panel, PanelHead, Pill, Sq, Status } from './ui'
import { monthToDate, planMonth, type ScreenProps, type TabId } from './Shell'

export default function Overview(props: ScreenProps & { goTo: (t: TabId) => void }) {
  const { ds } = props
  // One language in the account: a «streams» table would hold a single 100% row,
  // so the lead statuses take its place next to the ad funnel.
  const multi = new Set(ds.campaigns.map((c) => c.lang)).size > 1
  const status = hasStatusSnapshot(ds) && <StatusPath {...props} />
  return (
    <div className="@container">
      <div className="grid gap-[18px]">
        {hasPlan(ds) ? (
          <div className="grid gap-[18px] @[880px]:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            <Dynamics {...props} />
            <PlanCard ds={ds} />
          </div>
        ) : (
          <Dynamics {...props} />
        )}
        {hasStageHistory(ds) && <DealPath {...props} />}
        {multi && status}
        <div className="grid gap-[18px] @[880px]:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)]">
          <AdFunnel metrics={props.metrics} />
          {multi ? <Streams {...props} /> : status}
        </div>
        {ds.crm && <DataQuality ds={ds} />}
      </div>
    </div>
  )
}

// ------------------------------------------------------------- dynamics ----

type Series = 'spend' | 'cpl' | 'ctr'

const AXIS = { stroke: C.stone, fontSize: 11, tickLine: false, axisLine: false, tick: { fill: C.stone } }
/** The card stays with the pointer: the default 400ms glide lagged behind it. */
const TIP = { isAnimationActive: false }

function Dynamics({ rows, ds }: ScreenProps) {
  const [series, setSeries] = useState<Series>('spend')
  const data = dailySeries(rows)

  const legend: { c: string; l: string; dash?: boolean }[] =
    series === 'spend'
      ? [
          { c: M.spend.c, l: 'Расход' },
          { c: M.leads.c, l: 'Лиды' },
        ]
      : series === 'cpl'
        ? [
            { c: C.coal, l: 'Цена лида по дням' },
            ...(ds.plan.cpl > 0 ? [{ c: C.ember, l: `цель ${money(ds.plan.cpl)}`, dash: true }] : []),
          ]
        : [{ c: C.free, l: 'CTR по дням' }]

  return (
    <Panel className="grid content-start gap-3.5 px-5 py-[18px]">
      <PanelHead
        icon="trend"
        title="Динамика по дням"
        sub="Выбранный период и поток, день за днём."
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
      <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12.5px] text-stone">
        {legend.map((x) => (
          <span key={x.l} className="inline-flex items-center gap-1.5">
            {x.dash ? <span className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: x.c }} /> : <Sq color={x.c} />}
            {x.l}
          </span>
        ))}
      </div>

      <div className="-ml-2">
        {data.length === 0 ? (
          <Empty>За выбранный период нет показов. Расширьте период или выберите другой поток.</Empty>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <ComposedChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="v3Spend" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={M.spend.c} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={M.spend.c} stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="v3Cpl" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C.coal} stopOpacity={0.1} />
                  <stop offset="100%" stopColor={C.coal} stopOpacity={0.01} />
                </linearGradient>
                <linearGradient id="v3Ctr" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={C.free} stopOpacity={0.25} />
                  <stop offset="100%" stopColor={C.free} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={C.hair} vertical={false} />
              <XAxis dataKey="date" tickFormatter={dateShort} {...AXIS} minTickGap={18} />

              {series === 'spend' && (
                <>
                  <YAxis yAxisId="l" tickFormatter={(v) => '$' + compact(v)} {...AXIS} width={48} />
                  <YAxis yAxisId="r" orientation="right" tickFormatter={compact} {...AXIS} width={30} />
                  <Tooltip
                    {...TIP}
                    cursor={{ fill: C.soft }}
                    content={
                      <ChartTip
                        title={dateHuman}
                        rows={[
                          { key: 'spend', label: 'Расход', color: M.spend.c, fmt: money },
                          { key: 'leads', label: 'Лиды', color: M.leads.c, fmt: int },
                          { key: 'cpl', label: 'Цена лида', color: C.coal, fmt: moneySmart },
                        ]}
                      />
                    }
                  />
                  <Bar yAxisId="r" dataKey="leads" fill={M.leads.c} radius={[3, 3, 0, 0]} maxBarSize={9} isAnimationActive={false} />
                  <Area
                    yAxisId="l"
                    type="monotone"
                    dataKey="spend"
                    stroke={M.spend.c}
                    strokeWidth={2.2}
                    fill="url(#v3Spend)"
                    isAnimationActive={false}
                  />
                </>
              )}

              {series === 'cpl' && (
                <>
                  <YAxis tickFormatter={(v) => '$' + compact(v)} {...AXIS} width={44} />
                  <Tooltip
                    {...TIP}
                    cursor={{ stroke: C.pebble, strokeDasharray: '3 4' }}
                    content={<ChartTip title={dateHuman} rows={[{ key: 'cpl', label: 'Цена лида', color: C.coal, fmt: moneySmart }]} />}
                  />
                  <Area type="monotone" dataKey="cpl" stroke={C.coal} strokeWidth={2} fill="url(#v3Cpl)" dot={false} isAnimationActive={false} />
                  {ds.plan.cpl > 0 && <ReferenceLine y={ds.plan.cpl} stroke={C.ember} strokeDasharray="6 5" strokeWidth={1.6} />}
                </>
              )}

              {series === 'ctr' && (
                <>
                  <YAxis tickFormatter={(v) => v.toFixed(1) + '%'} {...AXIS} width={44} />
                  <Tooltip
                    {...TIP}
                    cursor={{ stroke: C.pebble, strokeDasharray: '3 4' }}
                    content={<ChartTip title={dateHuman} rows={[{ key: 'ctr', label: 'CTR', color: C.free, fmt: (v: number) => pct(v) }]} />}
                  />
                  <Area type="monotone" dataKey="ctr" stroke={C.free} strokeWidth={2.2} fill="url(#v3Ctr)" dot={false} isAnimationActive={false} />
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

function PlanCard({ ds }: { ds: Dataset }) {
  const month = monthToDate(ds)
  const y = ds.date_max.slice(0, 4)
  const hasCrm = month.qual_leads !== null
  const rows = [
    { label: 'Расход', v: month.spend, t: ds.plan.budget, fmt: money, color: M.spend.c },
    { label: 'Лиды', v: month.leads, t: ds.plan.leads, fmt: int, color: M.leads.c },
    ...(hasCrm ? [{ label: 'Квал-лиды', v: month.qual_leads || 0, t: ds.plan.qual, fmt: int, color: M.qual.c }] : []),
  ].filter((r) => r.t > 0)
  const targets = [
    { label: 'Цена лида', v: month.leads ? month.cpl : null, t: ds.plan.cpl },
    ...(hasCrm ? [{ label: 'Цена квала', v: month.qual_leads ? month.cpql : null, t: ds.plan.cpql }] : []),
  ].filter((t) => t.t > 0)

  return (
    <Panel className="grid content-start gap-4 px-5 py-[18px]">
      <PanelHead icon="flag" title="План месяца" sub={`${planMonth(ds)} ${y} · все потоки, фильтр периода не влияет`} />
      <div className="grid gap-3.5">
        {rows.map((r) => {
          const p = r.t > 0 ? (r.v / r.t) * 100 : 0
          return (
            <div key={r.label} className="grid gap-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex items-center gap-2 text-[13.5px] font-[560] text-coal">
                  <Sq color={r.color} />
                  {r.label}
                </span>
                <span className="tabular text-[12.5px] text-stone">
                  <b className="fig fig-s text-[18px] font-[640] text-coal">{r.fmt(r.v)}</b> из {r.fmt(r.t)}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <Meter value={r.v} max={r.t} color={r.color} />
                </div>
                <span className="tabular w-12 text-right text-[12.5px] font-semibold text-coal">{pct(p, 1)}</span>
              </div>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {targets.map((t) => {
          const ok = t.v !== null && t.v <= t.t
          return (
            <Kv key={t.label} label={t.label} value={t.v === null ? '—' : moneySmart(t.v)} sub={`цель ≤ ${money(t.t)}`}>
              {t.v !== null && (
                <div className="mt-1.5">
                  <Status ok={ok}>{ok ? 'в цели' : 'выше цели'}</Status>
                </div>
              )}
            </Kv>
          )
        })}
      </div>
    </Panel>
  )
}

// ------------------------------------------------------------ deal path ----

/**
 * The deal's path as a timeline: a track warming from a light violet at the qual
 * to a deep violet near the money, a station per stage reached, and one filled
 * node at the deepest stage this period. Only reached stages get a station: an
 * empty one would read as "measured, zero".
 */
function DealPath({ ds, idx, filters, metrics, basis, setBasis, goTo }: ScreenProps & { goTo: (t: TabId) => void }) {
  const funnel = stageFunnel(ds, idx, filters, basis, metrics.spend, stageLabel)
  const total = funnel.length
  const stops = funnel.filter((r) => r.depth === 0 || r.n > 0)
  const last = stops.length - 1

  return (
    <Panel className="grid gap-4 px-5 py-[18px]">
      <PanelHead
        icon="route"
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
            <Btn sm onClick={() => goTo('deals')}>
              Вся воронка <Icon name="chevron" size={13} />
            </Btn>
          </div>
        }
      />

      {stops.length === 0 || !stops[0].n ? (
        <Empty>За период нет квал-лидов — путь сделки появится с первым квалом.</Empty>
      ) : (
        <div className="-mx-2 overflow-x-auto px-2 pb-1 pt-2">
          <div
            className="relative grid"
            style={{ gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))`, minWidth: stops.length * 92 }}
          >
            <div
              className="absolute top-[18.5px] h-[3px] rounded-full"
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
                  type="button"
                  onClick={() => goTo('deals')}
                  className="press group relative row-span-5 grid grid-rows-subgrid justify-items-center rounded-[12px] px-1 pb-2 text-center hover:bg-soft"
                  title={`${s.label} · открыть воронку`}
                >
                  {/* every station sits in the same 40px box, centred on the track */}
                  <span className="relative grid h-10 w-10 place-items-center">
                    {deepest ? (
                      <span
                        className="grid h-8 w-8 place-items-center rounded-full text-white shadow-[0_0_0_4px_var(--color-card),0_0_0_7px_rgba(106,76,226,.18)]"
                        style={{ background: C.qual }}
                      >
                        <Icon name="check" size={16} stroke={2.4} />
                      </span>
                    ) : (
                      <span
                        className="h-4 w-4 rounded-full shadow-[0_0_0_4px_var(--color-card)] transition-transform duration-200 ease-out group-hover:scale-125"
                        style={{ background: tone }}
                      />
                    )}
                  </span>
                  <span className="mt-2 flex items-start px-1 text-[12px] font-[520] leading-[1.3] text-stone group-hover:text-coal">
                    {s.label}
                  </span>
                  <span className="fig mt-1 text-[26px] leading-none text-coal">{int(s.n)}</span>
                  <span className="tabular mt-2 rounded-[6px] px-2 py-0.5 text-[12px] font-[560] text-coal" style={{ background: tint(tone, 0.16) }}>
                    {s.cost === null ? '—' : moneySmart(s.cost)}
                  </span>
                  <span className="tabular mt-1 text-[11.5px] text-stone">{s.conv === null ? 'за квал' : `${pct(s.conv, 1)} из пред.`}</span>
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
 * The overview's view of a CRM that keeps only current statuses: the period's
 * leads split by where they are now, as the finance hexagon — pipeline first,
 * then the ones that stopped. Deal path's place, without claiming a «reached
 * the stage» the data cannot back.
 */
function StatusPath({ ds, idx, filters, metrics, goTo }: ScreenProps & { goTo: (t: TabId) => void }) {
  const board = statusBoard(statusTotals(ds, idx, filters), metrics.spend)
  const n = board.pipeline.length
  const parts = [
    ...board.pipeline.map((r, i) => ({ r, tone: statusTone(r, i, n, false) })),
    ...board.side.map((r, i) => ({ r, tone: statusTone(r, i, 0, true) })),
  ]
    .filter((x) => x.r.n > 0)
    .map(({ r, tone }) => ({
      label: r.label,
      value: r.n,
      color: tone,
      rows: r.cost !== null ? ([['Цена сделки', moneySmart(r.cost)]] as [string, string][]) : undefined,
    }))
  const won = board.pipeline.find((r) => r.won)

  return (
    <Panel className="grid content-start gap-4 px-5 py-[18px]">
      <PanelHead
        icon="route"
        title="Где сейчас лиды"
        hint={STATUS_HINT}
        sub="Текущий статус лидов периода в CRM, по дате заявки."
        right={
          <div className="flex flex-wrap items-center gap-2">
            {won && won.n > 0 && (
              <Pill tone="save">
                {int(won.n)} {plural(won.n, 'сделка', 'сделки', 'сделок')} · {moneySmart(won.cost!)} за сделку
              </Pill>
            )}
            <Btn sm onClick={() => goTo('deals')}>
              Все статусы <Icon name="chevron" size={13} />
            </Btn>
          </div>
        }
      />
      {board.total === 0 ? (
        <Empty>За период в CRM нет лидов со статусом.</Empty>
      ) : (
        <HexBlock
          size={176}
          fmt={int}
          aria="Лиды по текущему статусу"
          big={int(board.total)}
          bigSub={plural(board.total, 'лид в CRM', 'лида в CRM', 'лидов в CRM')}
          total={false}
          parts={parts}
        />
      )}
    </Panel>
  )
}

// ------------------------------------------------------------ ad funnel ----

function AdFunnel({ metrics: m }: { metrics: Metrics }) {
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
    <Panel className="grid content-start gap-4 px-5 py-[18px]">
      <PanelHead icon="funnel" title="Воронка рекламы" sub="Показы → клики → лиды → квал-лиды" />
      <div>
        {stages.map((s, i) => {
          // log scale so clicks and leads stay visible next to the impressions
          const w = Math.max(12, (Math.log10(s.value + 1) / Math.log10(max + 1)) * 100)
          return (
            <div key={s.label}>
              <div className="flex items-center gap-3">
                <span className="flex w-[92px] shrink-0 items-center gap-1.5 whitespace-nowrap text-[13.5px] font-[560] text-coal">
                  {s.label}
                  {s.hint && <InfoDot text={s.hint} />}
                </span>
                <div className="h-8 flex-1">
                  <div
                    className="flex h-full items-center justify-end rounded-[8px] pr-2.5 transition-[width] duration-700"
                    style={{ width: `${w}%`, background: s.fill }}
                  >
                    <span className="tabular text-[14px] font-[640] tracking-[-0.02em]" style={{ color: inkOn(s.fill) }}>
                      {int(s.value)}
                    </span>
                  </div>
                </div>
              </div>
              {i < stages.length - 1 && (
                <div className="ml-[104px] flex items-center gap-2 py-1.5 text-[12px] text-stone">
                  <Icon name="down" size={12} className="text-pebble" />
                  {convs[i].label} <span className="tabular font-semibold text-coal">{pct(convs[i].value)}</span>
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Kv label="CPM · 1000 показов" value={moneySmart(m.cpm)} />
        <Kv label="CPC · клик" value={moneySmart(m.cpc)} />
      </div>
    </Panel>
  )
}

// -------------------------------------------------------------- streams ----

function Streams({ rows, idx, metrics, crmRows }: ScreenProps) {
  const split = splitByLang(rows, idx, crmRows)
  const totalSpend = metrics.spend || 1
  const hasCrm = !!crmRows
  // WhatsApp quals have no campaign, hence no language — without their own row the
  // stream quals would not add up to the total.
  const waQual = (crmRows || []).reduce((s, r) => s + (r.campaign_id === WHATSAPP_ID ? r.qual : 0), 0)
  const th = 'px-2 py-[9px] text-right'
  const td = 'px-2 py-2.5 text-right tabular'
  const langs = split.map((s) => LANG_LABEL[s.lang]).join(' / ')

  return (
    <Panel className="grid content-start gap-4 px-5 py-[18px]">
      <PanelHead icon="pie" title={`Потоки ${langs || ''}`.trim()} sub="Разбивка по языку кампаний: весь расход — 100%." />

      {split.length > 0 && (
        <HexBlock
          size={176}
          fmt={money}
          aria="Расход по потокам"
          big={money(metrics.spend)}
          bigSub="расход"
          total={false}
          parts={split.map((s) => ({
            label: `Поток ${LANG_LABEL[s.lang]}`,
            value: s.metrics.spend,
            color: langColor(s.lang),
          }))}
        />
      )}

      <div className="-mx-1 overflow-x-auto">
        <table className="tbl w-full min-w-[540px] text-[13.5px]">
          <thead>
            <tr>
              <th className="py-[9px] pl-2 text-left">Поток</th>
              <th className={th}>Расход</th>
              <th className={th}>Доля</th>
              <th className={th}>Лиды</th>
              <th className={th}>CPL</th>
              {hasCrm && <th className={th}>Квалы</th>}
              {hasCrm && <th className={th}>CPQL</th>}
              <th className={`${th} pr-2`}>CTR</th>
            </tr>
          </thead>
          <tbody>
            {split.map((s) => (
              <tr key={s.lang}>
                <td className="py-2.5 pl-2">
                  <span className="inline-flex items-center gap-2 font-[560] text-coal">
                    <Sq color={langColor(s.lang)} />
                    {LANG_LABEL[s.lang]}
                  </span>
                </td>
                <td className={`${td} font-semibold text-coal`}>{money(s.metrics.spend)}</td>
                <td className={`${td} text-stone`}>{pct((s.metrics.spend / totalSpend) * 100, 1)}</td>
                <td className={`${td} text-coal`}>{int(s.metrics.leads)}</td>
                <td className={`${td} text-coal`}>{moneySmart(s.metrics.cpl)}</td>
                {hasCrm && (
                  <td className={`${td} font-semibold`} style={{ color: s.metrics.qual_leads ? M.qual.ink : C.pebble }}>
                    {int(s.metrics.qual_leads || 0)}
                  </td>
                )}
                {hasCrm && <td className={`${td} font-semibold text-coal`}>{s.metrics.qual_leads ? moneySmart(s.metrics.cpql!) : <Dash />}</td>}
                <td className={`${td} pr-2 text-stone`}>{pct(s.metrics.ctr)}</td>
              </tr>
            ))}
            {hasCrm && waQual > 0 && (
              <tr>
                <td className="py-2.5 pl-2">
                  <span className="inline-flex items-center gap-2 font-[560] text-coal">
                    <Sq color={WA_COLOR} />
                    WhatsApp
                    <InfoDot text={WHATSAPP_HINT} />
                  </span>
                </td>
                <td className={td}><Dash /></td>
                <td className={td}><Dash /></td>
                <td className={td}><Dash /></td>
                <td className={td}><Dash /></td>
                <td className={`${td} font-semibold`} style={{ color: M.qual.ink }}>{int(waQual)}</td>
                <td className={td}><Dash /></td>
                <td className={`${td} pr-2`}><Dash /></td>
              </tr>
            )}
            {split.length === 0 && (
              <tr>
                <td colSpan={hasCrm ? 8 : 6} className="py-6 text-center text-stone">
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
function DataQuality({ ds }: { ds: Dataset }) {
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

  const tone = rate >= 80 ? 'good' : rate >= 50 ? 'warn' : 'bad'

  return (
    <Panel className="px-5 py-3.5">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-stone">
          <Icon name="shield" size={16} className="text-stone" />
          <span className="font-[620] text-coal">Качество данных:</span> CRM сопоставлена с рекламой —
          <span className="tabular font-semibold text-coal">
            {int(c.rows_matched)} из {int(metaLeads)}
          </span>
          лидов Meta
          <Pill tone={tone}>{Math.round(rate)}%</Pill>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-[12.5px] text-stone">
          {skipped > 0 && <span className="hidden sm:inline">{int(skipped)} не сопоставлено</span>}
          <span
            className="grid h-8 w-8 place-items-center rounded-[9px] border border-hair bg-soft text-stone transition-transform duration-300 ease-[cubic-bezier(.22,1,.36,1)]"
            style={{ transform: open ? 'rotate(90deg)' : 'none' }}
          >
            <Icon name="chevron" size={15} />
          </span>
        </span>
      </button>

      <Collapse open={open}>
        {() => (
        <div className="mt-3.5 grid gap-6 border-t border-hair pt-3.5 text-[12.5px] lg:grid-cols-2">
          <div className="grid content-start gap-2.5">
            <div className="font-[620] text-coal">Лиды — лист «{c.tab}»</div>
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
            <div className="grid content-start gap-2.5">
              <div className="font-[620] text-coal">Квалы и воронка — лист «{c.hist_tab}»</div>
              <p className="text-stone">
                <span className="tabular font-semibold text-coal">{int(c.hist_rows_matched)}</span> из{' '}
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
      </Collapse>
    </Panel>
  )
}

function Reason({ label, n, note }: { label: string; n: number; note: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="fig fig-s w-10 shrink-0 text-right text-[16px] leading-none text-coal">{int(n)}</span>
      <span className="text-stone">
        <span className="font-[560] text-coal">{label}</span> — {note}
      </span>
    </div>
  )
}
