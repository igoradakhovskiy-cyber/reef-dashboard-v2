import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CreativeGroup, CrmDaily, Metrics } from './types'
import { aggregate, crmByAd, groupBy, hasStageHistory, stageRowsFor, stagesByAd, type Index, type StageRow } from './lib/data'
import { int, money, moneySmart, pct } from './lib/format'
import { assetUrl, BASIS_LABEL, QUAL_HINT, STAGE_HINT, stageLabel } from './config'
import { C, M, inkOn, stageTone } from './theme'
import { Btn, Chips, Empty, Icon, InfoDot, Kv, LangTag, Panel, PanelHead, Pill } from './ui'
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
    <div className="@container grid gap-[18px]">
      <Panel className="px-5 py-[18px]">
        <PanelHead
          icon="creatives"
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
        <div className="grid grid-cols-2 gap-3 @[600px]:grid-cols-3 @[600px]:gap-3.5 @[860px]:grid-cols-4 @[1060px]:grid-cols-5 @[1400px]:grid-cols-6">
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
  const hasCrm = m.qual_leads !== null

  // the finance board card: a white sheet with its tag line, the figure, a footer
  return (
    <button
      type="button"
      onClick={onClick}
      className="group grid overflow-hidden rounded-[14px] border border-hair bg-white text-left shadow-[0_1px_2px_rgba(24,24,27,.04)]
                 transition-[border-color,box-shadow] hover:border-hair2 hover:shadow-[0_4px_14px_rgba(0,0,0,.07)]"
    >
      <div className="relative m-1.5 mb-0 aspect-[4/5] overflow-hidden rounded-[10px] bg-soft2">
        {group.poster && !broken ? (
          <img
            src={assetUrl(group.poster)}
            alt={group.key}
            loading="lazy"
            onError={() => setBroken(true)}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="absolute inset-0 grid place-items-center text-[12px] text-stone">нет постера</div>
        )}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-2">
          <span className="flex items-center gap-1">
            <span className="tabular grid h-[19px] min-w-[19px] place-items-center rounded-[6px] bg-white px-1 text-[11px] font-semibold text-coal shadow-sm">
              {rank}
            </span>
            <LangTag lang={group.lang} />
          </span>
          {top ? (
            <Pill tone="good" className="shadow-sm">
              лучший
            </Pill>
          ) : (
            <span className="grid h-7 w-7 place-items-center rounded-[8px] bg-white/90 text-coal opacity-0 shadow-sm transition-opacity group-hover:opacity-100">
              <Icon name="arrow" size={13} />
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-1.5 px-3 pb-2.5 pt-2.5">
        <div className="truncate text-[13px] font-[500] text-ink2" title={group.key}>
          {group.key}
        </div>
        {hasCrm ? (
          <div className="flex items-baseline gap-1.5">
            <span className="fig text-[20px] leading-tight" style={{ color: m.qual_leads ? C.coal : C.pebble }}>
              {int(m.qual_leads!)}
            </span>
            <span className="text-[12.5px] text-stone">
              {m.qual_leads ? `квал. · ${moneySmart(m.cpql!)}` : 'квалов'}
            </span>
          </div>
        ) : (
          <div className="flex items-baseline gap-1.5">
            <span className="fig text-[20px] leading-tight text-coal">{int(m.leads)}</span>
            <span className="text-[12.5px] text-stone">лидов · {moneySmart(m.cpl)}</span>
          </div>
        )}
        {deepest ? (
          <span
            className="inline-flex max-w-full items-center gap-1 justify-self-start truncate rounded-[6px] px-1.5 py-px text-[11px] font-[560]"
            style={{ background: stageTone(deepest.depth, stages.length), color: inkOn(stageTone(deepest.depth, stages.length)) }}
            title={`${deepest.label} · ${deepest.stage}`}
          >
            {deepest.label} · {int(deepest.n)}
          </span>
        ) : (
          <span className="h-[18px]" />
        )}
        <div className="tabular mt-0.5 flex justify-between gap-2 border-t border-hair pt-[7px] text-[11.5px] text-stone">
          <span>{money(m.spend)}</span>
          <span>
            {int(m.leads)} лид. · {moneySmart(m.cpl)}
          </span>
        </div>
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
      className="fixed inset-0 z-50 grid place-items-center bg-[rgba(12,12,16,.42)] p-3 backdrop-blur-[2px] sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={group.key}
    >
      {/* The rounded shell clips, the inner layer scrolls with its bar hidden: a
          scrollbar on the shell itself sat outside the rounded corner as a stray strip. */}
      <div
        className="rise w-full max-w-[980px] overflow-hidden rounded-[18px] border border-hair bg-white shadow-[0_12px_32px_rgba(24,24,27,.14),0_2px_6px_rgba(24,24,27,.06)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="no-scrollbar flex max-h-[94vh] flex-col overflow-y-auto overscroll-contain sm:flex-row">
          <div className="shrink-0 p-3 sm:w-[384px]">
            <div
              className={`relative w-full overflow-hidden rounded-[12px] bg-soft2 ${
                showPreview && group.preview_url ? 'aspect-[320/622]' : 'aspect-[9/16]'
              }`}
            >
              {group.poster && (
                <img src={assetUrl(group.poster)} alt="" className="absolute inset-0 h-full w-full object-cover" />
              )}
              {showPreview && group.preview_url && (
                <MetaPreview title={group.key} src={group.preview_url} onError={() => setShowPreview(false)} />
              )}
            </div>
          </div>

          <div className="grid min-w-0 flex-1 content-start gap-4 p-5 sm:pl-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="truncate text-[18px] font-[640] text-coal">{group.key}</h3>
                  <LangTag lang={group.lang} />
                </div>
                <p className="mt-0.5 text-[12.5px] text-stone">
                  {context || `${group.ad_ids.length} объявл. · ${campaigns.length} камп.`}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] border border-hair bg-soft text-stone transition-colors hover:text-coal"
                aria-label="Закрыть"
              >
                <Icon name="close" size={15} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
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
              <p className="-mt-1.5 flex items-center gap-1.5 text-[12px] text-stone">
                Лидов в CRM за период: {int(m.crm_leads || 0)} (в Meta {int(m.leads)})
                <InfoDot text={QUAL_HINT} />
              </p>
            )}

            {stages.length > 0 && (
              <Panel className="px-4 py-3.5">
                <div className="mb-2.5 flex items-center gap-1.5 text-[13.5px] font-[620] text-coal">
                  {context ? 'Воронка в этой кампании' : 'Воронка этого креатива'}
                  <InfoDot text={STAGE_HINT} />
                </div>
                {reached.length === 0 ? (
                  <p className="text-[12.5px] text-stone">Квалов от этого креатива за период ещё нет.</p>
                ) : (
                  <div className="grid gap-1.5">
                    {stages.map((s) => {
                      const tone = stageTone(s.depth, stages.length)
                      const empty = s.n === 0
                      return (
                        <div key={s.stage} className={`flex items-center gap-3 ${empty ? 'opacity-40' : ''}`}>
                          <span
                            className="grid h-6 min-w-7 place-items-center rounded-[6px] px-1.5 text-[11.5px] font-semibold tabular"
                            style={{ background: empty ? C.hair : tone, color: empty ? C.coal : inkOn(tone) }}
                          >
                            {int(s.n)}
                          </span>
                          <span className="flex-1 truncate text-[13px] font-[500] text-coal" title={s.stage}>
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
              <div>
                <div className="mb-2 text-[12.5px] text-stone">Кампании</div>
                <div className="flex flex-wrap gap-1.5">
                  {campaigns.map((c) => (
                    <Pill key={c} tone="out" title={c}>
                      {c.length > 36 ? c.slice(0, 36) + '…' : c}
                    </Pill>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              {group.permalink && (
                <Btn primary href={group.permalink}>
                  Открыть в Instagram <Icon name="arrow" size={14} />
                </Btn>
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

/**
 * Meta's story preview is a fixed 320×622 page: the 9:16 story plus the «Реклама ♡»
 * bar under it. Squeezed into a narrower frame it cropped its right edge and the
 * bar; in a wider one it left white strips. The frame is rendered at that native
 * size and scaled to the room the card has, keeping the page's own proportions.
 */
const PREVIEW_W = 320
const PREVIEW_H = 622

function MetaPreview({ title, src, onError }: { title: string; src: string; onError: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setScale(Math.min(el.clientWidth / PREVIEW_W, el.clientHeight / PREVIEW_H) || 1)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={box} className="absolute inset-0 overflow-hidden">
      <iframe
        title={title}
        src={src}
        width={PREVIEW_W}
        height={PREVIEW_H}
        scrolling="no"
        onError={onError}
        className="absolute left-0 top-0 max-w-none border-0"
        style={{ width: PREVIEW_W, height: PREVIEW_H, transform: `scale(${scale})`, transformOrigin: '0 0' }}
      />
    </div>
  )
}

function Stat({ label, value, signal = false }: { label: string; value: string; signal?: boolean }) {
  return (
    <Kv
      label={
        <span className="flex items-center gap-1.5">
          {signal && <span className="h-2 w-2 rounded-full" style={{ background: M.qual.c }} />}
          {label}
        </span>
      }
      value={value}
      style={signal ? { background: M.qual.soft, borderColor: 'transparent' } : undefined}
    />
  )
}
