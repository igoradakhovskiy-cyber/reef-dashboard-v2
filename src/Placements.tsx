import { useMemo, useState } from 'react'
import { placementTable, type PlacementAgg } from './lib/data'
import { int, money, moneySmart, num1, pct } from './lib/format'
import { PLATFORM_LABEL, POSITION_LABEL, QUAL_EST_HINT } from './config'
import { C, PLATFORM_COLOR, inkOn, tint } from './theme'
import { Chips, Dash, Empty, InfoDot, Panel, PanelHead } from './ui'
import type { ScreenProps } from './Shell'

type Mode = 'position' | 'platform'

const label = (p: string) => PLATFORM_LABEL[p] || p
const posLabel = (p: string) => POSITION_LABEL[p] || p.replace(/_/g, ' ')
const colorOf = (p: string) => PLATFORM_COLOR[p] || C.pebble

/** Rolls placement rows up to the platform, keeping the modelled quals. */
function byPlatform(rows: PlacementAgg[]): PlacementAgg[] {
  const m = new Map<string, PlacementAgg>()
  for (const r of rows) {
    const cur = m.get(r.platform)
    if (!cur) {
      m.set(r.platform, { ...r, key: r.platform, position: 'all' })
      continue
    }
    cur.spend += r.spend
    cur.impressions += r.impressions
    cur.clicks += r.clicks
    cur.leads += r.leads
    cur.spend_share += r.spend_share
    if (cur.qual_est !== null && r.qual_est !== null) cur.qual_est += r.qual_est
  }
  for (const r of m.values()) {
    r.ctr = r.impressions ? (r.clicks / r.impressions) * 100 : 0
    r.cpl = r.leads ? r.spend / r.leads : 0
    r.cpql_est = r.qual_est && r.qual_est >= 0.5 ? r.spend / r.qual_est : null
  }
  return [...m.values()].sort((a, b) => b.spend - a.spend)
}

export default function Placements({ ds, idx, filters, crmRows }: ScreenProps) {
  const [mode, setMode] = useState<Mode>('position')
  const table = useMemo(() => placementTable(ds, idx, filters, crmRows), [ds, idx, filters, crmRows])
  const platforms = byPlatform(table.rows)
  const rows = mode === 'platform' ? platforms : table.rows
  const hasCrm = table.estimated
  const maxSpend = Math.max(1, ...rows.map((r) => r.spend))

  if (!ds.placement_daily) return <Empty>В этой сборке данных нет разбивки по плейсментам.</Empty>

  const totals = rows.reduce(
    (o, r) => {
      o.spend += r.spend
      o.leads += r.leads
      o.qual += r.qual_est || 0
      return o
    },
    { spend: 0, leads: 0, qual: 0 },
  )
  const th = 'px-2 py-2.5 text-right whitespace-nowrap'
  const td = 'px-2 py-3 text-right tabular'

  return (
    <div className="space-y-4">
      {/* where the money goes, platform by platform */}
      {platforms.length > 0 && (
        <Panel className="p-5 sm:p-6">
          <PanelHead title="Площадки" sub="Доля расхода за период" />
          <div className="mt-5 flex h-12 w-full gap-1.5">
            {platforms.map((p) => (
              <div
                key={p.key}
                className="flex h-full min-w-[6px] items-center overflow-hidden rounded-full px-4"
                style={{ width: `${p.spend_share}%`, background: colorOf(p.platform) }}
                title={`${label(p.platform)} · ${money(p.spend)} · ${pct(p.spend_share, 1)}`}
              >
                {p.spend_share >= 9 && (
                  <span
                    className="truncate text-[13px] font-bold"
                    style={{ color: inkOn(colorOf(p.platform)) }}
                  >
                    {label(p.platform)} · {pct(p.spend_share, 1)}
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {platforms.map((p) => (
              <div key={p.key} className="rounded-2xl bg-soft px-4 py-3">
                <div className="flex items-center gap-2 text-[12.5px] font-bold text-coal">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: colorOf(p.platform) }} />
                  {label(p.platform)}
                </div>
                <div className="mt-1 font-display text-[24px] font-medium tabular text-coal">{money(p.spend)}</div>
                <div className="text-[12px] font-semibold tabular text-stone">
                  {int(p.leads)} лидов · CPL {p.leads ? moneySmart(p.cpl) : '—'}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      <Panel className="p-5 sm:p-6">
        <PanelHead
          title={mode === 'platform' ? 'По площадкам' : 'Все плейсменты'}
          sub={
            mode === 'platform'
              ? 'Расход и лиды по площадкам за период'
              : `${table.rows.length} плейсментов за период, сортировка по расходу`
          }
          right={
            <Chips
              size="sm"
              label="Детализация"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'position', label: 'детально' },
                { value: 'platform', label: 'по площадкам' },
              ]}
            />
          }
        />

        {rows.length === 0 ? (
          <Empty>За выбранный период нет показов. Расширьте период или выберите другой поток.</Empty>
        ) : (
          <div className="-mx-1 mt-4 overflow-x-auto">
            <table className="tbl w-full min-w-[640px] text-[13.5px]">
              <thead>
                <tr>
                  <th className="py-2.5 pl-3 text-left">Плейсмент</th>
                  <th className={th}>Расход</th>
                  <th className={`${th} hidden md:table-cell`}>Показы</th>
                  <th className={`${th} hidden lg:table-cell`}>CTR</th>
                  <th className={th}>Лиды</th>
                  <th className={th}>CPL</th>
                  {hasCrm && (
                    <th className={th}>
                      <span className="inline-flex items-center gap-1.5">
                        Квалы, оценка <InfoDot text={QUAL_EST_HINT} />
                      </span>
                    </th>
                  )}
                  {hasCrm && <th className={`${th} pr-3`}>CPQL, оценка</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const color = colorOf(r.platform)
                  return (
                    <tr key={r.key}>
                      <td className="relative min-w-[200px] py-3 pl-1.5">
                        <span
                          className="absolute inset-y-[7px] left-0 rounded-full"
                          style={{ width: `${(r.spend / maxSpend) * 100}%`, background: tint(color, 0.13) }}
                        />
                        <span className="relative flex items-center gap-2.5 pl-2.5">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
                          <span className="font-bold text-coal">
                            {label(r.platform)}
                            {mode === 'position' && <span className="font-medium text-stone"> · {posLabel(r.position)}</span>}
                          </span>
                        </span>
                      </td>
                      <td className={`${td} whitespace-nowrap font-bold text-coal`}>
                        {money(r.spend)}
                        <span className="ml-1.5 text-[11.5px] font-semibold text-stone">{r.spend_share.toFixed(0)}%</span>
                      </td>
                      <td className={`${td} hidden text-stone md:table-cell`}>{int(r.impressions)}</td>
                      <td className={`${td} hidden text-stone lg:table-cell`}>{pct(r.ctr)}</td>
                      <td className={`${td} font-semibold text-coal`}>{int(r.leads)}</td>
                      <td className={`${td} whitespace-nowrap font-semibold text-coal`}>{r.leads ? moneySmart(r.cpl) : <Dash />}</td>
                      {hasCrm && (
                        <td className={`${td} font-semibold italic`} style={{ color: r.qual_est ? C.coal : C.pebble }}>
                          {r.qual_est ? '≈' + num1(r.qual_est) : '—'}
                        </td>
                      )}
                      {hasCrm && (
                        <td className={`${td} whitespace-nowrap pr-3 font-semibold italic text-stone`}>
                          {r.cpql_est ? '≈' + moneySmart(r.cpql_est) : '—'}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td className="py-3 pl-3 text-coal">Итого</td>
                  <td className={`${td} whitespace-nowrap font-semibold text-coal`}>{money(totals.spend)}</td>
                  <td className="hidden md:table-cell" />
                  <td className="hidden lg:table-cell" />
                  <td className={`${td} text-coal`}>{int(totals.leads)}</td>
                  <td className={`${td} whitespace-nowrap text-stone`}>
                    {totals.leads ? moneySmart(totals.spend / totals.leads) : <Dash />}
                  </td>
                  {hasCrm && <td className={`${td} italic text-coal`}>≈{num1(totals.qual)}</td>}
                  {hasCrm && (
                    <td className={`${td} whitespace-nowrap pr-3 italic text-coal`}>
                      {totals.qual >= 0.5 ? '≈' + moneySmart(totals.spend / totals.qual) : '—'}
                    </td>
                  )}
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        {hasCrm && (
          <p className="mt-4 rounded-[20px] bg-soft px-4 py-3 text-[12.5px] font-medium leading-relaxed text-stone">
            Квалы и CPQL здесь расчётные: плейсмента в CRM нет, поэтому квалы разнесены по доле лидов каждого
            объявления. Расход, показы, клики, лиды и CPL — фактические, из Meta.
            {table.qual_unattributed >= 0.5 && (
              <>
                {' '}
                {num1(table.qual_unattributed)} из {int(table.qual_total)} квалов разнести не удалось — их объявления не
                давали лидов в этом периоде.
              </>
            )}
            {table.qual_whatsapp > 0 && (
              <>
                {' '}
                Ещё {int(table.qual_whatsapp)} квал(ов) пришли через WhatsApp без UTM — объявление, а значит и
                плейсмент, у них неизвестны.
              </>
            )}
          </p>
        )}
      </Panel>
    </div>
  )
}
