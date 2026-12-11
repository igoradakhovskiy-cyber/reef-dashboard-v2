import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CreativeGroup, CrmDaily, Metrics } from './types'
import { aggregate, crmByAd, groupBy, hasStageHistory, stageRowsFor, stagesByAd, type Index, type StageRow } from './lib/data'
import { int, money, moneySmart, pct } from './lib/format'
import { assetUrl, BASIS_LABEL, QUAL_HINT, STAGE_HINT, stageLabel } from './config'
import { C, M, inkOn, stageTone } from './theme'
import { Chips, Empty, Icon, InfoDot, LangTag, Panel, PanelHead } from './ui'
import type { ScreenProps } from './Shell'

type SortKey = 'qual' | 'cpql' | 'leads' | 'cpl' | 'spend' | 'ctr'

export interface CreativeItem {
  group: CreativeGroup
  m: Metrics
  stages: StageRow[]
}
type Item = CreativeItem

export default function Creatives({ ds, idx, rows, crmRows, filters, basis }: ScreenProps) {
  const hasCrm = !!crmRows
  const [sort, setSort] = useState<SortKey>(hasCrm ? 'qual' : 'leads')
  const [open, setOpen] = useState<Item | null>(null)

  const items = useMemo<Item[]>(() => {
    const byKey = groupBy(rows, (r) => idx.adById.get(r.ad_id)?.name)
    const crmMap = crmByAd(crmRows)
    const stageMap = stagesByAd(ds, idx, filters, basis)
    const list: Item[] = []
    for (const [key, rs] of byKey) {
      const group = idx.creativeByKey.get(key)
      if (!group) continue
      const bucket = crmMap.get(key)
      const crmSlice: CrmDaily[] | null = hasCrm
        ? [{ date: '', campaign_id: '', ad_key: key, leads: bucket?.leads || 0, qual: bucket?.qual || 0 }]
        : null
      const m = aggregate(rs, crmSlice)
      if (m.impressions <= 0) continue
      list.push({ group, m, stages: stageRowsFor(stageMap.get(key), ds.crm?.stage_defs, m.spend, stageLabel) })
    }
    // creatives with no qual yet sort last rather than pretending to be cheap
    const worstIfNone = (v: number | null, has: number | null) => (has ? v! : Infinity)
    const sorters: Record<SortKey, (a: Item, b: Item) => number> = {
      qual: (a, b) =>
        (b.m.qual_leads || 0) - (a.m.qual_leads || 0) ||
        worstIfNone(a.m.cpql, a.m.qual_leads) - worstIfNone(b.m.cpql, b.m.qual_leads),
      cpql: (a, b) => worstIfNone(a.m.cpql, a.m.qual_leads) - worstIfNone(b.m.cpql, b.m.qual_leads),
      leads: (a, b) => b.m.leads - a.m.leads || a.m.cpl - b.m.cpl,
      cpl: (a, b) => (a.m.leads ? a.m.cpl : Infinity) - (b.m.leads ? b.m.cpl : Infinity),
      spend: (a, b) => b.m.spend - a.m.spend,
      ctr: (a, b) => b.m.ctr - a.m.ctr,
    }
    return list.sort(sorters[sort])
  }, [ds, rows, idx, sort, crmRows, hasCrm, filters, basis])

  const topIsMeaningful =
    (sort === 'qual' && (items[0]?.m.qual_leads || 0) > 0) || (sort === 'leads' && (items[0]?.m.leads || 0) > 0)

  return (
    <div>
      <Panel className="mb-4 p-5 sm:p-6">
        <PanelHead
          title="Работающие креативы"
          sub={
            `${items.length} креативов с показами за период · нажмите на постер, чтобы открыть превью и метрики` +
            (hasStageHistory(ds) ? ` · этапы ${BASIS_LABEL[basis]}` : '')
          }
          right={
            <Chips
              size="sm"
              label="Сортировка"
              value={sort}
              onChange={setSort}
              options={[
                ...(hasCrm
                  ? ([
                      { value: 'qual', label: 'по квалам' },
                      { value: 'cpql', label: 'по CPQL' },
                    ] as const)
                  : []),
                { value: 'leads', label: 'по лидам' },
                { value: 'cpl', label: 'по CPL' },
                { value: 'spend', label: 'по расходу' },
                { value: 'ctr', label: 'по CTR' },
              ]}
            />
          }
        />
      </Panel>

      {items.length === 0 ? (
        <Panel>
          <Empty>За период нет креативов с показами. Расширьте период или выберите другой поток.</Empty>
        </Panel>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {items.map((it, i) => (
            <Card key={it.group.key} it={it} rank={i + 1} top={i === 0 && topIsMeaningful} onClick={() => setOpen(it)} />
          ))}
        </div>
      )}

      {open && <CreativeModal it={open} idx={idx} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Card({ it, rank, top, onClick }: { it: Item; rank: number; top: boolean; onClick: () => void }) {
  const { group, m, stages } = it
  const [broken, setBroken] = useState(false)
  const deepest = [...stages].reverse().find((s) => s.depth > 0 && s.n > 0)

  return (
    <button
      onClick={onClick}
      className="group relative aspect-[9/16] w-full overflow-hidden rounded-[26px] bg-graphite text-left
                 shadow-[0_18px_40px_-24px_rgba(31,31,29,.7)] transition-transform duration-300 hover:-translate-y-1"
    >
      {group.poster && !broken ? (
        <img
          src={assetUrl(group.poster)}
          alt={group.key}
          loading="lazy"
          onError={() => setBroken(true)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-xs text-white/50">нет постера</div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/35" />

      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-2.5">
        <span className="flex items-center gap-1.5">
          <span className="grid h-6 min-w-6 place-items-center rounded-full bg-white/90 px-1.5 text-[11px] font-bold tabular text-coal">
            {rank}
          </span>
          <LangTag lang={group.lang} />
        </span>
        {top ? (
          <span className="rounded-full bg-signal px-2 py-0.5 text-[10.5px] font-bold text-coal">лучший</span>
        ) : (
          <span className="grid h-8 w-8 place-items-center rounded-full bg-white/85 text-coal opacity-0 transition-opacity group-hover:opacity-100">
            <Icon name="arrow" size={14} stroke={2} />
          </span>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-0 p-3">
        <div className="truncate text-[12.5px] font-semibold text-white/95" title={group.key}>
          {group.key}
        </div>
        {/* the metric pill — the dark "Aspirin ×2" capsule from the reference */}
        <div className="mt-2 flex items-center gap-2 rounded-full bg-black/45 p-1 pr-3 backdrop-blur-md">
          {m.qual_leads !== null ? (
            <>
              <span className="grid h-8 min-w-8 place-items-center rounded-full px-1.5 font-display text-[16px] font-medium tabular" style={{ background: M.qual.c, color: inkOn(M.qual.c) }}>
                {int(m.qual_leads)}
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block text-[10px] font-medium text-white/75">квалов · CPQL</span>
                <span className="block truncate text-[12.5px] font-semibold tabular text-white">
                  {m.qual_leads ? moneySmart(m.cpql!) : '—'}
                </span>
              </span>
            </>
          ) : (
            <>
              <span className="grid h-8 min-w-8 place-items-center rounded-full bg-white px-1.5 font-display text-[16px] tabular text-coal">
                {int(m.leads)}
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block text-[10px] font-medium text-white/75">лидов · CPL</span>
                <span className="block truncate text-[12.5px] font-semibold tabular text-white">{moneySmart(m.cpl)}</span>
              </span>
            </>
          )}
        </div>
        <div className="mt-1.5 px-1 text-[11px] font-medium tabular text-white/85">
          {money(m.spend)} · {int(m.leads)} лидов · CPL {moneySmart(m.cpl)}
        </div>
        {deepest && (
          <div className="mt-1 px-1">
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
              style={{ background: stageTone(deepest.depth, stages.length), color: inkOn(stageTone(deepest.depth, stages.length)) }}
              title={`${deepest.label} · ${deepest.stage}`}
            >
              {deepest.label} · {int(deepest.n)}
            </span>
          </div>
        )}
      </div>
    </button>
  )
}

/**
 * Preview and numbers of one creative. `context` narrows the numbers to one ad
 * (opened from a campaign row): it replaces the creative-wide counts under the
 * title and says whose numbers these are.
 */
export function CreativeModal({
  it,
  idx,
  onClose,
  context,
}: {
  it: Item
  idx: Index
  onClose: () => void
  context?: string
}) {
  const { group, m, stages } = it
  const [showPreview, setShowPreview] = useState(true)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  const campaigns = group.campaign_ids.map((id) => idx.campById.get(id)?.name).filter(Boolean) as string[]
  const reached = stages.filter((s) => s.n > 0)

  // Portalled: the screen wrapper animates `transform`, which would otherwise become
  // the containing block of this fixed overlay and trap it inside the screen.
  return createPortal(
    <div
      data-modal
      className="fixed inset-0 z-50 grid place-items-center bg-[#1f1f1d]/55 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={group.key}
    >
      {/* The rounded shell clips, the inner layer scrolls with its bar hidden: a
          scrollbar on the shell itself sat outside the rounded corner as a stray strip. */}
      <div
        className="rise w-full max-w-4xl overflow-hidden rounded-[32px] bg-fog shadow-[0_40px_90px_-30px_rgba(0,0,0,.6)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-scrollbar flex max-h-[94vh] flex-col overflow-y-auto overscroll-contain sm:flex-row">
          <div className="shrink-0 p-3 sm:w-[320px]">
            <div className="relative aspect-[9/16] w-full overflow-hidden rounded-[24px] bg-graphite">
              {group.poster && (
                <img src={assetUrl(group.poster)} alt="" className="absolute inset-0 h-full w-full object-cover" />
              )}
              {showPreview && group.preview_url && (
                <iframe
                  title={group.key}
                  src={group.preview_url}
                  className="absolute inset-0 h-full w-full border-0"
                  scrolling="no"
                  onError={() => setShowPreview(false)}
                />
              )}
            </div>
          </div>

          <div className="min-w-0 flex-1 p-5 sm:pl-3 sm:pt-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="truncate font-display text-[26px] font-normal text-coal">{group.key}</h3>
                  <LangTag lang={group.lang} />
                </div>
                <p className="mt-0.5 text-[12.5px] font-medium text-stone">
                  {context || `${group.ad_ids.length} объявл. · ${campaigns.length} камп.`}
                </p>
              </div>
              <button
                onClick={onClose}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-graphite text-white transition-colors hover:bg-graphite2"
                aria-label="Закрыть"
              >
                <Icon name="close" size={16} stroke={2} />
              </button>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-x-4 gap-y-4">
              <Stat label="Расход" value={money(m.spend)} />
              <Stat label="Лиды" value={int(m.leads)} />
              <Stat label="CPL" value={moneySmart(m.cpl)} />
              <Stat label="Показы" value={int(m.impressions)} />
              <Stat label="Клики" value={int(m.clicks)} />
              <Stat label="CTR" value={pct(m.ctr)} />
              {m.qual_leads !== null ? (
                <>
                  <Stat label="Квал-лиды" value={int(m.qual_leads)} signal />
                  <Stat label="Цена квала" value={m.qual_leads ? moneySmart(m.cpql!) : '—'} />
                  <Stat label="% квала" value={pct(m.qual_rate || 0, 1)} />
                </>
              ) : (
                <>
                  <Stat label="CPM" value={moneySmart(m.cpm)} />
                  <Stat label="CPC" value={moneySmart(m.cpc)} />
                  <Stat label="Квал-лиды" value="ждёт CRM" />
                </>
              )}
            </div>
            {m.qual_leads !== null && (
              <p className="mt-3 flex items-center gap-1.5 text-[12px] text-stone">
                Лидов в CRM за период: {int(m.crm_leads || 0)} (в Meta {int(m.leads)})
                <InfoDot text={QUAL_HINT} />
              </p>
            )}

            {stages.length > 0 && (
              <Panel className="mt-5 p-4">
                <div className="mb-3 flex items-center gap-1.5 text-[13px] font-semibold text-coal">
                  {context ? 'Воронка в этой кампании' : 'Воронка этого креатива'}
                  <InfoDot text={STAGE_HINT} />
                </div>
                {reached.length === 0 ? (
                  <p className="text-[12.5px] text-stone">Квалов от этого креатива за период ещё нет.</p>
                ) : (
                  <div className="space-y-1.5">
                    {stages.map((s) => {
                      const tone = stageTone(s.depth, stages.length)
                      const empty = s.n === 0
                      return (
                        <div key={s.stage} className={`flex items-center gap-3 ${empty ? 'opacity-40' : ''}`}>
                          <span
                            className="grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[11.5px] font-semibold tabular"
                            style={{ background: empty ? C.hair : tone, color: empty ? C.coal : inkOn(tone) }}
                          >
                            {int(s.n)}
                          </span>
                          <span className="flex-1 truncate text-[12.5px] font-semibold text-coal" title={s.stage}>
                            {s.label}
                          </span>
                          <span className="text-[12.5px] font-semibold tabular text-coal">
                            {s.cost === null ? '—' : moneySmart(s.cost)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </Panel>
            )}

            {!context && campaigns.length > 0 && (
              <div className="mt-5">
                <div className="mb-2 text-[12px] font-medium text-stone">Кампании</div>
                <div className="flex flex-wrap gap-1.5">
                  {campaigns.map((c) => (
                    <span key={c} className="rounded-full bg-white px-2.5 py-1 text-[11.5px] font-medium text-stone ring-1 ring-black/5" title={c}>
                      {c.length > 36 ? c.slice(0, 36) + '…' : c}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-3">
              {group.permalink && (
                <a
                  href={group.permalink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-graphite px-4 text-[13px] font-semibold text-white transition-colors hover:bg-graphite2"
                >
                  Открыть в Instagram <Icon name="arrow" size={14} />
                </a>
              )}
              {!group.preview_url && (
                <span className="text-[12px] text-stone">Живое превью недоступно, показан постер</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function Stat({ label, value, signal = false }: { label: string; value: string; signal?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-[12px] font-bold text-stone">{label}</div>
      <div className="mt-0.5 flex items-center gap-1.5">
        {signal && <span className="h-2.5 w-2.5 rounded-full" style={{ background: M.qual.c, boxShadow: `inset 0 0 0 1px ${C.signalDeep}` }} />}
        <span className="truncate font-display text-[24px] font-medium tabular leading-tight text-coal">{value}</span>
      </div>
    </div>
  )
}

