import { useState } from 'react'
import type { Ad, CreativeGroup, CrmStageDef, DailyRow, Metrics } from './types'
import {
  aggregate,
  deepStages,
  groupBy,
  stageRowsFor,
  stagesByCampaign,
  stagesByCampaignAd,
  type CrmBucket,
  type Index,
} from './lib/data'
import { int, money, moneySmart, pct } from './lib/format'
import {
  assetUrl,
  BASIS_LABEL,
  stageLabel,
  stageShort,
  WHATSAPP_HINT,
  WHATSAPP_ID,
  WHATSAPP_LABEL,
} from './config'
import { CreativeModal, type CreativeItem } from './Creatives'
import { C, M, WA_COLOR, inkOn, langColor, stageTone, tint } from './theme'
import { Collapse, Empty, Icon, InfoDot, LangTag, Panel, PanelHead } from './ui'
import type { ScreenProps } from './Shell'

interface Group {
  id: string
  rows: DailyRow[]
  m: Metrics
}
type StageBucket = Map<string, number> | undefined

function rankGroups(rows: DailyRow[], keyFn: (r: DailyRow) => string | undefined): Group[] {
  return [...groupBy(rows, keyFn).entries()]
    .map(([id, rs]) => ({ id, rows: rs, m: aggregate(rs) }))
    .sort((a, b) => b.m.spend - a.m.spend)
}

/**
 * Column geometry. With the deep funnel on, the numbers are wider than the card,
 * so the table scrolls sideways under a sticky name column.
 */
const NAME_MIN = 330
const GAP = 8
function cellsWidth(hasCrm: boolean, stageN: number): number {
  const widths = [96, 52, 68, ...(hasCrm ? [52, 68] : []), ...Array(stageN).fill(90), 60]
  return widths.reduce((a, b) => a + b, 0) + GAP * (widths.length - 1)
}
const ROW_CHROME = 24 + 14 + 12 + 12 + 2 * 30 + 30
// bg-inherit: the sticky cell takes the opaque background of its row, hover and open state included
// on a phone the numbers leave no room for the name: the name takes its own line, the numbers go under it
const STICKY = 'sticky left-0 z-10 bg-inherit self-stretch flex items-center gap-3 flex-1 min-w-0 max-sm:basis-full max-sm:pb-1'

function Cells({
  m,
  crm,
  hasCrm,
  stages,
  stageBucket,
  stageCount,
  noSpend = false,
}: {
  m: Metrics
  crm?: CrmBucket
  hasCrm: boolean
  stages: CrmStageDef[]
  stageBucket: StageBucket
  stageCount: number
  noSpend?: boolean
}) {
  const dash = <span className="text-pebble">—</span>
  return (
    <div className="flex shrink-0 items-center gap-2 text-[13.5px] tabular max-sm:w-full max-sm:justify-end max-sm:pb-2.5">
      <span className="w-20 text-right font-semibold text-coal sm:w-24">{noSpend ? dash : money(m.spend)}</span>
      <span className="w-[52px] text-right text-coal">{noSpend ? dash : int(m.leads)}</span>
      <span className="w-[68px] text-right text-coal">{noSpend ? dash : moneySmart(m.cpl)}</span>
      {hasCrm && (
        <span className="w-[52px] text-right font-semibold" style={{ color: crm?.qual ? M.qual.ink : C.pebble }}>
          {crm ? int(crm.qual) : '—'}
        </span>
      )}
      {hasCrm && (
        <span className="hidden w-[68px] text-right font-semibold text-coal sm:inline">
          {crm?.qual && !noSpend ? moneySmart(m.spend / crm.qual) : '—'}
        </span>
      )}
      {stages.map((d) => {
        const n = stageBucket?.get(d.key) || 0
        const tone = stageTone(d.depth, stageCount)
        return (
          <span key={d.key} className="hidden w-[90px] items-baseline justify-end gap-1.5 lg:flex">
            {stageBucket && n ? (
              <span
                className="inline-grid h-5 min-w-5 place-items-center rounded-[5px] px-1.5 text-[11.5px] font-semibold"
                style={{ background: tone, color: inkOn(tone) }}
              >
                {int(n)}
              </span>
            ) : (
              <span className="text-pebble">{stageBucket ? '0' : '—'}</span>
            )}
            <span className="text-[11px] text-stone">{n && !noSpend ? moneySmart(m.spend / n) : ''}</span>
          </span>
        )
      })}
      <span className="hidden w-[60px] text-right text-stone sm:inline">{noSpend ? '—' : pct(m.ctr)}</span>
    </div>
  )
}

function HeadRow({ hasCrm, stages }: { hasCrm: boolean; stages: CrmStageDef[] }) {
  return (
    <div className="hidden items-center border-b border-hair bg-card text-[12px] font-[560] text-stone sm:flex">
      <div className={`${STICKY} py-[9px] pl-3 pr-3`}>
        <span className="w-[14px]" />
        <span>Кампания</span>
      </div>
      <div className="flex shrink-0 items-center gap-2 pr-3">
        <span className="w-20 text-right sm:w-24">Расход</span>
        <span className="w-[52px] text-right">Лиды</span>
        <span className="w-[68px] text-right">CPL</span>
        {hasCrm && <span className="w-[52px] text-right">Квалы</span>}
        {hasCrm && <span className="w-[68px] text-right">CPQL</span>}
        {stages.map((d) => (
          <span key={d.key} className="hidden w-[90px] text-right leading-tight lg:inline" title={d.key}>
            {stageShort(d.key)}
          </span>
        ))}
        <span className="w-[60px] text-right">CTR</span>
      </div>
    </div>
  )
}

function Chevron({ open }: { open: boolean }) {
  return (
    <span
      className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[6px] border transition-[rotate,background-color,color,border-color] duration-300 ease-[cubic-bezier(.22,1,.36,1)] ${
        open ? 'rotate-90 border-hair2 bg-white text-coal' : 'border-hair bg-soft text-stone'
      }`}
    >
      <Icon name="chevron" size={12} stroke={2.2} />
    </span>
  )
}

interface OpenAd {
  it: CreativeItem
  from: HTMLElement
  context: string
}

/**
 * One ad's numbers in the creative card's shape. The ad's own media wins over
 * the creative group's: the group keeps one preview for a concept that may run
 * as several ads, and the row the user clicked is this one.
 */
function adItem(
  ad: Ad,
  rows: DailyRow[],
  crm: CrmBucket | undefined,
  hasCrm: boolean,
  stageBucket: Map<string, number> | undefined,
  idx: Index,
  defs: CrmStageDef[] | undefined,
): CreativeItem {
  const g = idx.creativeByKey.get(ad.name)
  const c = ad.creative
  const group: CreativeGroup = {
    key: ad.name,
    lang: ad.lang,
    poster: c.poster ?? g?.poster ?? null,
    poster_w: c.poster_w ?? g?.poster_w ?? null,
    poster_h: c.poster_h ?? g?.poster_h ?? null,
    video_id: c.video_id ?? g?.video_id ?? null,
    permalink: c.permalink ?? g?.permalink ?? null,
    preview_url: c.preview_url ?? g?.preview_url ?? null,
    ad_ids: [ad.id],
    campaign_ids: [ad.campaign_id],
  }
  const crmSlice = hasCrm
    ? [{ date: '', campaign_id: ad.campaign_id, ad_key: ad.name, leads: crm?.leads || 0, qual: crm?.qual || 0 }]
    : null
  const m = aggregate(rows, crmSlice)
  return { group, m, stages: stageRowsFor(stageBucket, defs, m.spend, stageLabel) }
}

export default function Campaigns({ ds, idx, rows, crmRows, filters, basis }: ScreenProps) {
  const [openCamp, setOpenCamp] = useState<string | null>(null)
  const [openAdset, setOpenAdset] = useState<string | null>(null)
  const [openAd, setOpenAd] = useState<OpenAd | null>(null)

  const camps = rankGroups(rows, (r) => idx.adById.get(r.ad_id)?.campaign_id)
  const maxSpend = Math.max(1, ...camps.map((c) => c.m.spend))
  const hasCrm = !!crmRows
  const noMetrics = aggregate([])

  const stages = deepStages(ds, idx, filters, basis)
  const stageCount = ds.crm?.stage_defs?.length || 1
  const stageByCamp = stagesByCampaign(ds, idx, filters, basis)
  const stageByCampAd = stagesByCampaignAd(ds, idx, filters, basis)
  const emptyStages: Map<string, number> = new Map()

  const byCamp = new Map<string, CrmBucket>()
  const byCampAd = new Map<string, CrmBucket>()
  for (const r of crmRows || []) {
    for (const key of [r.campaign_id, r.ad_key ? `${r.campaign_id}|${r.ad_key}` : null]) {
      if (!key) continue
      const target = key === r.campaign_id ? byCamp : byCampAd
      const b = target.get(key) || { leads: 0, qual: 0 }
      b.leads += r.leads
      b.qual += r.qual
      target.set(key, b)
    }
  }

  // When the landing page passes {{adset.id}} (Lagoon), the CRM resolves quals per
  // adset — and per ad inside it, so a creative reused across adsets stays apart.
  const perAdset = !!crmRows?.some((r) => r.adset_id)
  const byAdset = new Map<string, CrmBucket>()
  const byAdsetAd = new Map<string, CrmBucket>()
  if (perAdset) {
    for (const r of crmRows || []) {
      if (!r.adset_id) continue
      for (const [target, key] of [
        [byAdset, r.adset_id],
        [byAdsetAd, r.ad_key ? `${r.adset_id}|${r.ad_key}` : null],
      ] as const) {
        if (!key) continue
        const b = target.get(key) || { leads: 0, qual: 0 }
        b.leads += r.leads
        b.qual += r.qual
        target.set(key, b)
      }
    }
  }
  const zero: CrmBucket = { leads: 0, qual: 0 }
  const adBucket = (ad: Ad) =>
    perAdset ? byAdsetAd.get(`${ad.adset_id}|${ad.name}`) || zero : byCampAd.get(`${ad.campaign_id}|${ad.name}`)
  const adsetBucket = (id: string) => (perAdset ? byAdset.get(id) || zero : undefined)

  return (
    <Panel className="px-2.5 py-3 sm:px-3.5 sm:py-3.5">
      <PanelHead
        icon="campaigns"
        className="px-2 pb-3 pt-1"
        title="Кампании → адсеты → объявления"
        sub={
          'Нажмите на кампанию, чтобы раскрыть её. Сортировка по расходу.' +
          (hasCrm && !perAdset ? ' В выгрузке CRM нет адсета, поэтому квалы на этом уровне — прочерк.' : '') +
          (stages.length ? ` Этапы ${BASIS_LABEL[basis]}.` : '')
        }
      />
      <div className="overflow-x-auto">
        <div
          className="divide-y divide-hair lg:min-w-(--tw)"
          style={{ ['--tw' as string]: `${NAME_MIN + ROW_CHROME + cellsWidth(hasCrm, stages.length)}px` }}
        >
          <HeadRow hasCrm={hasCrm} stages={stages} />
          {camps.map((c) => {
            const camp = idx.campById.get(c.id)
            const open = openCamp === c.id
            const w = (c.m.spend / maxSpend) * 100
            return (
              <div key={c.id} className="bg-card">
                <button
                  onClick={() => {
                    setOpenCamp(open ? null : c.id)
                    setOpenAdset(null)
                  }}
                  aria-expanded={open}
                  className={`flex w-full items-center text-left transition-colors max-sm:flex-wrap ${open ? 'bg-soft' : 'bg-card hover:bg-soft'} active:bg-soft2`}
                >
                  <div className={`${STICKY} py-3 pl-3 pr-3`}>
                    <div
                      className="absolute bottom-1 left-[46px] h-[3px] rounded-[2px]"
                      style={{ width: `calc(${w}% - 52px)`, background: tint(camp ? langColor(camp.lang) : C.stone, 0.7) }}
                    />
                    <Chevron open={open} />
                    <div className="relative flex min-w-0 flex-1 items-center gap-2">
                      <span className="truncate text-[13.5px] font-[600] text-coal max-sm:whitespace-normal max-sm:[overflow-wrap:anywhere]" title={camp?.name}>
                        {camp?.name || c.id}
                      </span>
                      {camp && <LangTag lang={camp.lang} />}
                    </div>
                  </div>
                  <div className="pr-3 max-sm:w-full">
                    <Cells
                      m={c.m}
                      crm={byCamp.get(c.id)}
                      hasCrm={hasCrm}
                      stages={stages}
                      stageBucket={stageByCamp.get(c.id) || emptyStages}
                      stageCount={stageCount}
                    />
                  </div>
                </button>

                <Collapse open={open}>
                  {() => (
                  <div className="pb-2">
                    <AdsetList
                      idx={idx}
                      rows={c.rows}
                      openAdset={openAdset}
                      setOpenAdset={setOpenAdset}
                      adBucket={adBucket}
                      adsetBucket={adsetBucket}
                      hasCrm={hasCrm}
                      stages={stages}
                      stageByCampAd={stageByCampAd}
                      stageCount={stageCount}
                      onOpenAd={(ad, adsetName, from) => {
                        // Without an adset in the CRM, its leads and quals for this creative
                        // cover every adset of the campaign it runs in, so the Meta side is
                        // widened to the same scope — or CPQL would divide one adset's spend
                        // by all the quals. With adset ids the card is this ad alone.
                        const scope = c.rows.filter((r) => {
                          const a = idx.adById.get(r.ad_id)
                          return a?.name === ad.name && (!perAdset || a.adset_id === ad.adset_id)
                        })
                        const adsets = new Set(scope.map((r) => idx.adById.get(r.ad_id)?.adset_id)).size
                        const name = camp?.name || c.id
                        setOpenAd({
                          from,
                          it: adItem(
                            ad,
                            scope,
                            adBucket(ad),
                            hasCrm,
                            stageByCampAd.get(`${ad.campaign_id}|${ad.name}`),
                            idx,
                            ds.crm?.stage_defs,
                          ),
                          context:
                            adsets > 1
                              ? `Креатив в кампании ${name}, сумма по ${adsets} адсетам: в CRM нет адсета, поэтому квалы можно посчитать только так`
                              : `Объявление в кампании ${name}${adsetName ? `, адсет ${adsetName}` : ''}`,
                        })
                      }}
                    />
                  </div>
                  )}
                </Collapse>
              </div>
            )
          })}
          {(byCamp.get(WHATSAPP_ID)?.qual || stageByCamp.get(WHATSAPP_ID)) && (
            <div className="flex items-center bg-card max-sm:flex-wrap">
              <div className={`${STICKY} py-3 pl-3 pr-3`}>
                <span className="w-[22px]" />
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: WA_COLOR }} />
                  <span className="truncate text-[13.5px] font-[600] text-coal">{WHATSAPP_LABEL}</span>
                  <InfoDot text={WHATSAPP_HINT} />
                </div>
              </div>
              <div className="pr-3 max-sm:w-full">
                <Cells
                  m={noMetrics}
                  crm={byCamp.get(WHATSAPP_ID)}
                  hasCrm={hasCrm}
                  stages={stages}
                  stageBucket={stageByCamp.get(WHATSAPP_ID) || emptyStages}
                  stageCount={stageCount}
                  noSpend
                />
              </div>
            </div>
          )}
          {camps.length === 0 && <Empty>За выбранный период ни одна кампания не открутилась.</Empty>}
        </div>
      </div>
      {openAd && (
        <CreativeModal
          key={`${openAd.it.group.key}|${openAd.context}`}
          it={openAd.it}
          from={openAd.from}
          request={openAd}
          idx={idx}
          context={openAd.context}
          onClose={() => setOpenAd(null)}
        />
      )}
    </Panel>
  )
}

type OnOpenAd = (ad: Ad, adsetName: string | undefined, from: HTMLElement) => void

function AdsetList({
  idx,
  rows,
  openAdset,
  setOpenAdset,
  adBucket,
  adsetBucket,
  hasCrm,
  stages,
  stageByCampAd,
  stageCount,
  onOpenAd,
}: {
  idx: Index
  rows: DailyRow[]
  openAdset: string | null
  setOpenAdset: (v: string | null) => void
  adBucket: (ad: Ad) => CrmBucket | undefined
  adsetBucket: (id: string) => CrmBucket | undefined
  hasCrm: boolean
  stages: CrmStageDef[]
  stageByCampAd: Map<string, Map<string, number>>
  stageCount: number
  onOpenAd: OnOpenAd
}) {
  const adsets = rankGroups(rows, (r) => idx.adById.get(r.ad_id)?.adset_id)
  return (
    <div className="ml-[22px] space-y-0.5 border-l-[1.5px] border-hair2 bg-card pl-3">
      {adsets.map((s) => {
        const adset = idx.adsetById.get(s.id)
        const open = openAdset === s.id
        return (
          <div key={s.id}>
            <button
              onClick={() => setOpenAdset(open ? null : s.id)}
              aria-expanded={open}
              className="flex w-full items-center gap-3 rounded-[9px] bg-card pr-3 text-left transition-colors hover:bg-soft active:bg-soft2 max-sm:flex-wrap max-sm:gap-0"
            >
              <div className={`${STICKY} rounded-l-[9px] py-2 pl-2`}>
                <Chevron open={open} />
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-[520] text-ink2 max-sm:whitespace-normal max-sm:[overflow-wrap:anywhere]" title={adset?.name}>
                  {adset?.name || s.id}
                </span>
              </div>
              <Cells
                m={s.m}
                crm={adsetBucket(s.id)}
                hasCrm={hasCrm}
                stages={stages}
                stageBucket={undefined}
                stageCount={stageCount}
              />
            </button>
            <Collapse open={open}>
              {() => (
              <AdList
                idx={idx}
                rows={s.rows}
                adBucket={adBucket}
                hasCrm={hasCrm}
                stages={stages}
                stageByCampAd={stageByCampAd}
                stageCount={stageCount}
                onOpen={(ad, from) => onOpenAd(ad, adset?.name, from)}
              />
              )}
            </Collapse>
          </div>
        )
      })}
    </div>
  )
}

function AdList({
  idx,
  rows,
  adBucket,
  hasCrm,
  stages,
  stageByCampAd,
  stageCount,
  onOpen,
}: {
  idx: Index
  rows: DailyRow[]
  adBucket: (ad: Ad) => CrmBucket | undefined
  hasCrm: boolean
  stages: CrmStageDef[]
  stageByCampAd: Map<string, Map<string, number>>
  stageCount: number
  onOpen: (ad: Ad, from: HTMLElement) => void
}) {
  const ads = rankGroups(rows, (r) => r.ad_id)
  return (
    <div className="ml-[22px] space-y-0.5 border-l-[1.5px] border-hair2 bg-card py-1 pl-3">
      {ads.map((a) => {
        const ad = idx.adById.get(a.id)
        const crm = ad ? adBucket(ad) : undefined
        return (
          <button
            key={a.id}
            type="button"
            disabled={!ad}
            onClick={(e) => ad && onOpen(ad, e.currentTarget)}
            title={ad ? `Открыть креатив ${ad.name}` : undefined}
            className="group/ad flex w-full items-center gap-3 rounded-[9px] bg-card pr-3 text-left transition-colors hover:bg-soft active:bg-soft2 max-sm:flex-wrap max-sm:gap-0"
          >
            <div className={`${STICKY} rounded-l-[9px] py-1.5 pl-2`}>
              <span className="w-[22px]" />
              <span className="relative shrink-0">
                {ad?.creative.poster ? (
                  <img
                    src={assetUrl(ad.creative.poster)}
                    alt=""
                    className="h-9 w-[20px] rounded-md object-cover transition-transform duration-200 group-hover/ad:scale-110"
                    loading="lazy"
                  />
                ) : (
                  <span className="block h-9 w-[20px] rounded-md bg-soft2" />
                )}
              </span>
              <span className="min-w-0 truncate text-[13px] text-stone transition-colors group-hover/ad:text-coal max-sm:whitespace-normal max-sm:[overflow-wrap:anywhere]">
                {ad?.name || a.id}
              </span>
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-[7px] border border-hair2 bg-white text-coal opacity-0 transition-opacity group-hover/ad:opacity-100 group-focus-visible/ad:opacity-100">
                <Icon name="arrow" size={11} stroke={2.2} />
              </span>
            </div>
            <Cells
              m={a.m}
              crm={crm}
              hasCrm={hasCrm}
              stages={stages}
              stageBucket={ad ? stageByCampAd.get(`${ad.campaign_id}|${ad.name}`) || new Map() : undefined}
              stageCount={stageCount}
            />
          </button>
        )
      })}
    </div>
  )
}
