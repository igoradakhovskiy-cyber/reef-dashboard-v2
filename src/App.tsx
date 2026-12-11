import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Dataset } from './types'
import {
  aggregate,
  buildIndex,
  buildPresets,
  daysBetween,
  filterCrm,
  filterRows,
  geoTable,
  type DateBasis,
  type Filters,
} from './lib/data'
import { decryptDataset, fetchEncrypted, type EncBlob } from './lib/crypto'
import { normalize } from './lib/adapt'
import { TAB_LEDE } from './config'
import Gate from './Gate'
import { Banners, Footer, PageHead, Sidebar, TopBar, Vitals, type Tab, type TabId } from './Shell'
import { int, money, moneySmart, plural } from './lib/format'
import type { Metrics } from './types'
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
  { id: 'overview', label: 'Обзор', title: 'Обзор рекламы', icon: 'home' },
  {
    id: 'compare',
    label: 'Срез',
    title: 'Срез по периодам',
    icon: 'compare',
    lede: 'Те же цифры, что на остальных экранах, только по периодам: колонки — месяцы или окна по 7 и 14 дней, от свежего к старому.',
  },
  {
    id: 'deals',
    label: 'Сделки',
    title: 'Воронка продаж',
    icon: 'deals',
    section: 'Продажи',
    lede: 'Сколько квал-лидов дошло до каждого этапа сделки и во что обошёлся каждый этап.',
  },
  {
    id: 'geo',
    label: 'География',
    title: 'География',
    icon: 'geo',
    section: 'Продажи',
    lede: 'Расход из Meta по стране показа, квал-лиды из CRM по стране в карточке клиента.',
  },
  {
    id: 'campaigns',
    label: 'Кампании',
    title: 'Кампании',
    icon: 'campaigns',
    section: 'Реклама',
    lede: 'Кампания → адсет → объявление. Строка объявления открывает карточку креатива.',
  },
  {
    id: 'placements',
    label: 'Плейсменты',
    title: 'Плейсменты',
    icon: 'placements',
    section: 'Реклама',
    lede: 'Где показывалась реклама: площадки и места размещения, расход и лиды каждого.',
  },
  {
    id: 'creatives',
    label: 'Креативы',
    title: 'Креативы',
    icon: 'creatives',
    section: 'Реклама',
    lede: 'Креативы с показами за период. Нажмите на карточку, чтобы открыть превью и все метрики.',
  },
]

const MON_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const dayGen = (iso: string) => `${Number(iso.slice(8, 10))} ${MON_GEN[Number(iso.slice(5, 7)) - 1]}`

/** One sentence for the overview, the way the finance page sums up its period. */
function overviewLede(m: Metrics, from: string, to: string) {
  const span = from === to ? `${dayGen(from)}` : `С ${dayGen(from)} по ${dayGen(to)}`
  if (!m.spend && !m.leads) return `${span} реклама не откручивалась.`
  let s = `${span} потрачено ${money(m.spend)}, пришло ${int(m.leads)} ${plural(m.leads, 'лид', 'лида', 'лидов')}`
  if (m.leads) s += ` по ${moneySmart(m.cpl)}`
  if (m.qual_leads !== null) {
    s += m.qual_leads
      ? `, из них ${int(m.qual_leads)} ${plural(m.qual_leads, 'квал-лид', 'квал-лида', 'квал-лидов')} по ${moneySmart(m.cpql!)}.`
      : ', квал-лидов за период пока нет.'
  } else s += '.'
  return s
}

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
      // the top bar is sticky from 900px up; on phones the nav strip is
      if (top < 0) window.scrollBy({ top: top - (window.innerWidth >= 900 ? 80 : 64) })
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

  const logout = local
    ? undefined
    : () => {
        write(sessionStorage, PW_KEY, null)
        write(localStorage, PW_KEY, null)
        location.reload()
      }

  return (
    <div className="min-h-screen xl:py-3.5">
      <div
        className="mx-auto min-h-screen bg-white nav:grid nav:grid-cols-[244px_minmax(0,1fr)]
                   xl:min-h-[calc(100vh-28px)] xl:max-w-[1520px] xl:overflow-clip xl:rounded-[18px] xl:border xl:border-hair2 xl:shadow-[0_1px_3px_rgba(0,0,0,.04)]"
      >
        <Sidebar
          ds={ds}
          idx={idx}
          filters={filters}
          setFilters={setFilters}
          tabs={tabs}
          tab={tab}
          setTab={setTab}
          counts={counts}
          onLogout={logout}
        />

        <div className="flex min-w-0 flex-col">
          <TopBar ds={ds} current={current} filters={filters} setFilters={setFilters} />

          <div className="grid min-w-0 gap-[18px] px-3.5 pb-14 pt-3.5 nav:px-6 nav:pt-[22px]">
            <PageHead
              ds={ds}
              title={current.title}
              lede={current.id === 'overview' ? overviewLede(metrics, filters.from, filters.to) : TAB_LEDE[current.id] ?? current.lede}
              filters={filters}
              setFilters={setFilters}
              presets={presets}
              dates={tab !== 'compare'}
            />
            {/* the tiles sum up the chosen dates; «Срез» has its own periods and would contradict them */}
            {tab !== 'compare' && (
              <Vitals ds={ds} metrics={metrics} rows={rows} crmRows={crmRows} days={daysBetween(filters.from, filters.to)} />
            )}

            <div ref={screenTop} className="-mt-[18px]" />
            <Banners ds={ds} />

            <main key={tab} className={`min-w-0 ${dir === 'right' ? 'screen-right' : 'screen-left'}`}>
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
      </div>
    </div>
  )
}

function CenterMsg({ title, body, spinner = false }: { title: string; body: string; spinner?: boolean }) {
  return (
    <div className="grid min-h-screen place-items-center bg-desk px-6">
      <div className="text-center">
        {spinner && (
          <div className="mx-auto mb-5 h-8 w-8 animate-spin rounded-full border-2 border-hair2 border-t-coal" />
        )}
        <div className="text-[18px] font-[640] text-coal">{title}</div>
        {body && <div className="mt-2 max-w-md text-[13.5px] text-stone">{body}</div>}
      </div>
    </div>
  )
}
