import { useState } from 'react'
import type { GeoRow } from './lib/data'
import { geoTable, hasStageGeo } from './lib/data'
import { int, money, moneySmart, pct, plural } from './lib/format'
import { GEO_HINT, GEO_STAGES, stageLabel, stageShort } from './config'
import { C, M, inkOn, stageTone, tint } from './theme'
import { Chips, Dash, Empty, Panel, PanelHead } from './ui'
import type { ScreenProps } from './Shell'

const SHOW = 12
const MIN_QUAL = 3
type SortKey = 'spend' | 'qual' | 'cpql'

interface StageCol {
  key: string
  color: string
}

/**
 * Country P&L at full width — on the old page it shared a row with the funnel and
 * scrolled sideways; here every stage column fits.
 */
export default function Geo({ ds, idx, filters }: ScreenProps) {
  const [sort, setSort] = useState<SortKey>('spend')
  const [all, setAll] = useState(false)

  const rowsAll = geoTable(ds, idx, filters)
  const defs = ds.crm?.stage_defs || []
  const stageCols: StageCol[] = hasStageGeo(ds)
    ? GEO_STAGES.flatMap((key) => {
        const def = defs.find((d) => d.key === key)
        return def ? [{ key, color: stageTone(def.depth, defs.length) }] : []
      })
    : []

  const delivered = rowsAll.filter((r) => !r.no_delivery)
  const offGeo = rowsAll.filter((r) => r.no_delivery)
  const sorters: Record<SortKey, (a: GeoRow, b: GeoRow) => number> = {
    spend: (a, b) => b.spend - a.spend,
    qual: (a, b) => b.qual - a.qual || b.spend - a.spend,
    cpql: (a, b) => (a.cpql ?? Infinity) - (b.cpql ?? Infinity) || b.spend - a.spend,
  }
  const sorted = [...delivered].sort(sorters[sort])
  const rows = all ? sorted : sorted.slice(0, SHOW)
  const maxSpend = Math.max(1, ...sorted.map((r) => r.spend))

  const totals = rowsAll.reduce(
    (o, r) => {
      o.spend += r.spend
      o.leads += r.leads
      o.crm_leads += r.crm_leads
      o.qual += r.qual
      for (const [k, n] of r.stages) o.stages.set(k, (o.stages.get(k) || 0) + n)
      return o
    },
    { spend: 0, leads: 0, crm_leads: 0, qual: 0, stages: new Map<string, number>() },
  )

  // three headline countries: where the money goes, where the quals come from, the cheapest qual
  const bySpend = [...delivered].sort(sorters.spend)[0]
  const byQual = [...delivered].sort(sorters.qual)[0]
  // a single lucky qual is noise, not a cheap country
  const byCpql = [...delivered].filter((r) => r.cpql !== null && r.qual >= MIN_QUAL).sort(sorters.cpql)[0]

  const th = 'px-2 py-2.5 text-right whitespace-nowrap'
  const td = 'px-2 py-3 text-right tabular'

  return (
    <div className="space-y-4">
      {delivered.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {bySpend && <Lead label="Больше всего расхода" r={bySpend} main={money(bySpend.spend)} sub={`${pct((bySpend.spend / (totals.spend || 1)) * 100, 1)} бюджета`} />}
          {byQual && byQual.qual > 0 && (
            <Lead label="Больше всего квалов" r={byQual} main={`${int(byQual.qual)} ${plural(byQual.qual, 'квал', 'квала', 'квалов')}`} sub={byQual.cpql === null ? '' : `по ${moneySmart(byQual.cpql)} за квал`} />
          )}
          {byCpql && (
            <Lead label={`Самый дешёвый квал · от ${MIN_QUAL} квалов`} r={byCpql} main={moneySmart(byCpql.cpql!)} sub={`${int(byCpql.qual)} ${plural(byCpql.qual, 'квал', 'квала', 'квалов')} за ${money(byCpql.spend)}`} signal />
          )}
        </div>
      )}

      <Panel className="p-5 sm:p-6">
        <PanelHead
          title="Страны"
          hint={GEO_HINT}
          sub={`${delivered.length} ${plural(delivered.length, 'страна', 'страны', 'стран')} с показами за период`}
          right={
            <Chips
              size="sm"
              label="Сортировка"
              value={sort}
              onChange={setSort}
              options={[
                { value: 'spend', label: 'по расходу' },
                { value: 'qual', label: 'по квалам' },
                { value: 'cpql', label: 'по CPQL' },
              ]}
            />
          }
        />

        {rows.length === 0 ? (
          <Empty>За период нет показов ни в одной стране.</Empty>
        ) : (
          <>
            <div className="-mx-1 mt-4 overflow-x-auto">
              <table className="tbl w-full min-w-[760px] text-[13.5px]">
                <thead>
                  <tr>
                    <th className="py-2.5 pl-3 text-left">Страна</th>
                    <th className={th}>Расход</th>
                    <th className={th}>Лиды</th>
                    <th className={th}>CPL</th>
                    <th className={th}>Квалы</th>
                    {stageCols.map((c) => (
                      <th key={c.key} className={th} title={stageLabel(c.key)}>
                        {stageShort(c.key)}
                      </th>
                    ))}
                    <th className={th}>CPQL</th>
                    <th className={`${th} pr-3`}>% квала</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <Row key={r.country} r={r} maxSpend={maxSpend} stageCols={stageCols} td={td} />
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="py-3 pl-3 text-coal">Итого</td>
                    <td className={`${td} font-semibold text-coal`}>{money(totals.spend)}</td>
                    <td className={`${td} text-stone`}>{int(totals.leads)}</td>
                    <td className={`${td} text-stone`}>{totals.leads ? moneySmart(totals.spend / totals.leads) : <Dash />}</td>
                    <td className={td} style={{ color: M.qual.ink }}>{int(totals.qual)}</td>
                    {stageCols.map((c) => (
                      <StageCell key={c.key} n={totals.stages.get(c.key) || 0} color={c.color} td={td} />
                    ))}
                    <td className={`${td} font-semibold text-coal`}>{totals.qual ? moneySmart(totals.spend / totals.qual) : <Dash />}</td>
                    <td className={`${td} pr-3 text-coal`}>
                      {totals.crm_leads ? pct((totals.qual / totals.crm_leads) * 100, 1) : <Dash />}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {sorted.length > SHOW && (
              <button
                onClick={() => setAll(!all)}
                className="mt-4 inline-flex h-9 items-center rounded-full bg-graphite px-4 text-[12.5px] font-bold text-white transition-colors hover:bg-graphite2"
              >
                {all ? 'Свернуть' : `Показать все ${sorted.length}`}
              </button>
            )}

            {offGeo.length > 0 && (
              <div className="mt-5 rounded-[22px] bg-soft px-4 py-3.5">
                <p className="text-[12.5px] leading-relaxed text-stone">
                  Ещё {offGeo.length} {plural(offGeo.length, 'страна', 'страны', 'стран')} есть в CRM, но рекламу там не
                  показывали: человек кликнул из другой страны, а номер телефона остался домашним. Расход на них не
                  относится, поэтому CPQL не считаем.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5 text-[12px]">
                  {offGeo
                    .slice()
                    .sort((a, b) => b.qual - a.qual || b.crm_leads - a.crm_leads)
                    .map((r) => (
                      <span key={r.country} className="rounded-full bg-white px-2.5 py-1 font-medium text-stone ring-1 ring-black/5">
                        <span className="text-coal">{r.name}</span>{' '}
                        <span className="tabular">
                          {int(r.crm_leads)} {plural(r.crm_leads, 'лид', 'лида', 'лидов')}
                        </span>
                        {r.qual > 0 && (
                          <span className="tabular font-semibold text-coal">
                            {' '}
                            · {int(r.qual)} {plural(r.qual, 'квал', 'квала', 'квалов')}
                          </span>
                        )}
                        {stageCols.map((c) => {
                          const n = r.stages.get(c.key) || 0
                          return n > 0 ? (
                            <span key={c.key} className="tabular font-semibold text-coal">
                              {' '}
                              · {int(n)} {stageShort(c.key).toLowerCase()}
                            </span>
                          ) : null
                        })}
                      </span>
                    ))}
                </div>
              </div>
            )}
          </>
        )}
      </Panel>
    </div>
  )
}

function Lead({ label, r, main, sub, signal = false }: { label: string; r: GeoRow; main: string; sub: string; signal?: boolean }) {
  return (
    <Panel className="px-5 py-4" style={signal ? { background: C.signal } : undefined}>
      <div className="text-[12px] font-medium" style={{ color: signal ? C.coal : C.stone }}>
        {label}
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-3">
        <span className="truncate font-display text-[26px] font-medium text-coal">{r.name}</span>
        <span className="shrink-0 font-display text-[24px] font-medium tabular text-coal">{main}</span>
      </div>
      {sub && (
        <div className="mt-0.5 text-[12px] tabular" style={{ color: signal ? C.coal : C.stone }}>
          {sub}
        </div>
      )}
    </Panel>
  )
}

function Row({ r, maxSpend, stageCols, td }: { r: GeoRow; maxSpend: number; stageCols: StageCol[]; td: string }) {
  const stageLines = stageCols
    .map((c) => {
      const n = r.stages.get(c.key) || 0
      return n ? `\n${stageLabel(c.key)}: ${int(n)} · ${moneySmart(r.spend / n)} за штуку` : ''
    })
    .join('')
  const title =
    `${r.name} · ${r.country}\n` +
    `Расход ${money(r.spend)} · показы ${int(r.impressions)} · клики ${int(r.clicks)}\n` +
    `Лиды Meta: ${int(r.leads)} · записано в CRM: ${int(r.crm_leads)}\n` +
    `Квалов: ${int(r.qual)}` +
    stageLines

  return (
    <tr title={title}>
      <td className="relative min-w-[170px] py-3 pl-1.5">
        <span
          className="absolute inset-y-[7px] left-0 rounded-full"
          style={{ width: `${(r.spend / maxSpend) * 100}%`, background: tint(M.spend.c, 0.08) }}
        />
        <span className="relative pl-2.5 font-bold text-coal">{r.name}</span>
      </td>
      <td className={`${td} font-semibold text-coal`}>{money(r.spend)}</td>
      <td className={`${td} font-semibold text-coal`}>{int(r.leads)}</td>
      <td className={`${td} font-medium text-stone`}>{r.cpl === null ? <Dash /> : moneySmart(r.cpl)}</td>
      <td className={`${td} font-bold`} style={{ color: r.qual ? M.qual.ink : C.pebble }}>
        {int(r.qual)}
      </td>
      {stageCols.map((c) => (
        <StageCell key={c.key} n={r.stages.get(c.key) || 0} color={c.color} td={td} />
      ))}
      <td className={td}>
        {r.cpql === null ? (
          <Dash />
        ) : (
          <span className="rounded-full px-2 py-0.5 font-bold" style={{ background: M.cpql.soft, color: M.cpql.ink }}>{moneySmart(r.cpql)}</span>
        )}
      </td>
      <td className={`${td} pr-3 font-semibold text-coal`}>{r.qual_rate === null || !r.qual ? <Dash /> : pct(r.qual_rate, 1)}</td>
    </tr>
  )
}

/** A stage count as a small disc in the stage's colour, so the funnel reads across the row. */
function StageCell({ n, color, td }: { n: number; color: string; td: string }) {
  return (
    <td className={td}>
      {n ? (
        <span
          className="inline-grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[12px] font-semibold"
          style={{ background: color, color: inkOn(color) }}
        >
          {int(n)}
        </span>
      ) : (
        <span className="text-pebble">0</span>
      )}
    </td>
  )
}

