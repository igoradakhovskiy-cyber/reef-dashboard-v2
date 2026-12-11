import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Dataset } from './types'
import {
  aggregate,
  buildIndex,
  buildPresets,
  filterCrm,
  filterRows,
  geoTable,
  type DateBasis,
  type Filters,
} from './lib/data'
import { decryptDataset, fetchEncrypted, type EncBlob } from './lib/crypto'
import { normalize } from './lib/adapt'
import Gate from './Gate'
import {
  Banners,
  BottomBar,
  FilterRow,
  Footer,
  MobileHeader,
  TopBand,
  Vitals,
  useCompact,
  type Tab,
  type TabId,
} from './Shell'
import Overview from './Overview'
import Deals from './Deals'
import Geo from './Geo'
import Campaigns from './Campaigns'
import Placements from './Placements'
import Creatives from './Creatives'
import Compare from './Compare'

const PROJECT = 'The Reef'
// Own key: several dashboards live on the same github.io origin, a shared key
// would make one dashboard's saved password overwrite another's.
const PW_KEY = 'reef_v2_pw'

function read(store: Storage, key: string): string | null {
  try {
    return store.getItem(key)
  } catch {
    return null
  }
}
function write(store: Storage, key: string, v: string | null) {
  try {
    if (v) store.setItem(key, v)
    else store.removeItem(key)
  } catch {
    /* private mode / blocked storage: never break the page over it */
  }
}

const ALL_TABS: Tab[] = [
  { id: 'overview', label: 'Обзор', title: 'Обзор', icon: 'overview' },
  { id: 'compare', label: 'Срез', title: 'Срез', icon: 'compare' },
  { id: 'deals', label: 'Сделки', title: 'Воронка продаж', icon: 'deals' },
  { id: 'geo', label: 'География', title: 'География', icon: 'geo' },
  { id: 'campaigns', label: 'Кампании', title: 'Кампании', icon: 'campaigns' },
  { id: 'placements', label: 'Плейсменты', title: 'Плейсменты', icon: 'placements' },
  { id: 'creatives', label: 'Креативы', title: 'Креативы', icon: 'creatives' },
]

const tabFromHash = (): TabId | null => {
  const h = location.hash.replace(/^#\/?/, '')
  return (ALL_TABS.find((t) => t.id === h)?.id as TabId) || null
}

export default function App() {
  const [enc, setEnc] = useState<EncBlob | null>(null)
  const [ds, setDs] = useState<Dataset | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [gateErr, setGateErr] = useState<string | null>(null)
  const [filters, setFilters] = useState<Filters | null>(null)
  /** Lives here because the overview, campaigns and creatives all show stage numbers. */
  const [basis, setBasis] = useState<DateBasis>('lead')
  const [tab, setTabState] = useState<TabId>(() => tabFromHash() || 'overview')
  const [dir, setDir] = useState<'right' | 'left'>('right')
  const screenTop = useRef<HTMLDivElement>(null)
  const compact = useCompact()

  const local = import.meta.env.DEV && new URLSearchParams(location.search).has('local')

  useEffect(() => {
    if (local) {
      // dev only: plaintext .data/latest.json via the vite middleware, no password
      fetch('/__local-data')
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Нет .data/latest.json'))))
        .then((raw: unknown) => {
          const d: Dataset = normalize(raw)
          setDs(d)
          setFilters({ from: d.date_min, to: d.date_max, lang: 'all' })
        })
        .catch((e) => setErr(e.message))
      return
    }
    fetchEncrypted()
      .then(setEnc)
      .catch((e) => setErr(e.message))
  }, [local])

  useEffect(() => {
    if (!enc) return
    const saved = read(localStorage, PW_KEY) ?? read(sessionStorage, PW_KEY)
    if (saved) unlock(saved, true, !!read(localStorage, PW_KEY))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enc])

  async function unlock(pw: string, silent = false, remember = false): Promise<boolean> {
    if (!enc) return false
    try {
      const d = normalize(await decryptDataset(enc, pw))
      setDs(d)
      setFilters({ from: d.date_min, to: d.date_max, lang: 'all' })
      write(sessionStorage, PW_KEY, pw)
      write(localStorage, PW_KEY, remember ? pw : null)
      setGateErr(null)
      return true
    } catch {
      write(sessionStorage, PW_KEY, null)
      write(localStorage, PW_KEY, null)
      if (!silent) setGateErr('Пароль не подошёл. Проверьте раскладку и попробуйте ещё раз.')
      return false
    }
  }

  const idx = useMemo(() => (ds ? buildIndex(ds) : null), [ds])
  const rows = useMemo(
    () => (ds && idx && filters ? filterRows(ds, idx, filters) : []),
    [ds, idx, filters],
  )
  const crmRows = useMemo(
    () => (ds && idx && filters ? filterCrm(ds, idx, filters) : null),
    [ds, idx, filters],
  )
  const metrics = useMemo(() => aggregate(rows, crmRows), [rows, crmRows])

  const tabs = useMemo(() => {
    if (!ds) return []
    return ALL_TABS.filter((t) => {
      if (t.id === 'deals' || t.id === 'geo') return !!ds.crm
      if (t.id === 'placements') return !!ds.placement_daily
      return true
    })
  }, [ds])

  // Counts on the tabs: what is waiting behind each screen for the current filter.
  const counts = useMemo<Partial<Record<TabId, number>>>(() => {
    if (!ds || !idx || !filters) return {}
    const camps = new Set<string>()
    const ads = new Map<string, number>()
    for (const r of rows) {
      const ad = idx.adById.get(r.ad_id)
      if (!ad) continue
      camps.add(ad.campaign_id)
      ads.set(ad.name, (ads.get(ad.name) || 0) + r.impressions)
    }
    const creatives = [...ads.entries()].filter(([k, imp]) => imp > 0 && idx.creativeByKey.has(k)).length
    return {
      deals: metrics.qual_leads ?? undefined,
      geo: ds.crm ? geoTable(ds, idx, filters).filter((r) => !r.no_delivery).length : undefined,
      campaigns: camps.size,
      creatives,
    }
  }, [ds, idx, filters, rows, metrics.qual_leads])

  const setTab = useCallback(
    (next: TabId) => {
      setTabState((cur) => {
        if (cur === next) return cur
        const order = ALL_TABS.map((t) => t.id)
        setDir(order.indexOf(next) > order.indexOf(cur) ? 'right' : 'left')
        return next
      })
      if (location.hash !== '#' + next) history.replaceState(null, '', '#' + next)
      // a new screen starts at its top, not wherever the previous one was scrolled to
      const top = screenTop.current?.getBoundingClientRect().top ?? 0
      // the top band is sticky from md up; on phones the title bar scrolls away
      if (top < 0) window.scrollBy({ top: top - (window.innerWidth >= 768 ? 96 : 16) })
    },
    [],
  )

  // browser back/forward and pasted links
  useEffect(() => {
    const onHash = () => {
      const t = tabFromHash()
      if (t) setTab(t)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [setTab])

  // ← → switch screens, unless the user is typing or working inside a control
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      const el = document.activeElement as HTMLElement | null
      const free = !el || el === document.body || el.closest('[data-tabbar]')
      if (!free || document.querySelector('[data-modal]')) return
      const ids = tabs.map((t) => t.id)
      const i = ids.indexOf(tab)
      const next = ids[(i + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length]
      if (next) {
        e.preventDefault()
        setTab(next)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tabs, tab, setTab])

  // a tab that this dataset does not have falls back to the overview
  useEffect(() => {
    if (tabs.length && !tabs.some((t) => t.id === tab)) setTab('overview')
  }, [tabs, tab, setTab])

  if (err) return <CenterMsg title="Данные не загрузились" body={err} />
  if (!ds && !enc) return <CenterMsg title="Загружаю данные" body="" spinner />
  if (!ds || !idx || !filters)
    return (
      <Gate
        project={PROJECT}
        error={gateErr}
        onSubmit={(pw, remember) => unlock(pw, false, remember)}
      />
    )

  const presets = buildPresets(ds.date_min, ds.date_max)
  const current = tabs.find((t) => t.id === tab) || tabs[0]
  const shared = { ds, idx, filters, rows, crmRows, metrics, basis, setBasis }

  return (
    <div className="min-h-screen p-0 sm:p-3 lg:p-4">
      <div className="mx-auto max-w-[1600px] overflow-clip bg-fog shadow-[0_30px_80px_-40px_rgba(18,18,17,.5)] sm:rounded-[34px]">
        <TopBand ds={ds} tabs={tabs} tab={tab} current={current} setTab={setTab} counts={counts} compact={compact} />
        <MobileHeader ds={ds} current={current} />

        {/* pb-28 on phones: room under the floating bottom bar */}
        <div className="px-4 pb-28 sm:px-6 md:pb-6 xl:px-8">
          <FilterRow ds={ds} filters={filters} setFilters={setFilters} presets={presets} dates={tab !== 'compare'} />
          {/* the tiles sum up the chosen dates; «Срез» has its own periods and would contradict them */}
          {tab !== 'compare' && <Vitals ds={ds} metrics={metrics} />}

          <div ref={screenTop} />
          <Banners ds={ds} />

          <main key={tab} className={`mt-6 ${dir === 'right' ? 'screen-right' : 'screen-left'}`}>
            {tab === 'overview' && <Overview {...shared} goTo={setTab} />}
            {tab === 'compare' && <Compare {...shared} />}
            {tab === 'deals' && <Deals {...shared} />}
            {tab === 'geo' && <Geo {...shared} />}
            {tab === 'campaigns' && <Campaigns {...shared} />}
            {tab === 'placements' && <Placements {...shared} />}
            {tab === 'creatives' && <Creatives {...shared} />}
          </main>

          <Footer ds={ds} />
        </div>
      </div>
      <BottomBar tabs={tabs} tab={tab} setTab={setTab} counts={counts} />
    </div>
  )
}

function CenterMsg({ title, body, spinner = false }: { title: string; body: string; spinner?: boolean }) {
  return (
    <div className="min-h-screen grid place-items-center px-6 bg-fog">
      <div className="text-center">
        {spinner && (
          <div className="mx-auto mb-5 h-9 w-9 rounded-full border-2 border-hair border-t-graphite animate-spin" />
        )}
        <div className="font-display text-2xl font-medium text-coal">{title}</div>
        {body && <div className="text-sm text-stone mt-2 max-w-md">{body}</div>}
      </div>
    </div>
  )
}
