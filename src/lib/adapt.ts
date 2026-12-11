import type { Crm, CrmUnmatched, Dataset, GeoDailyRow } from '../types'

/**
 * Every dashboard made from this template reads ONE dataset shape (types.ts).
 * The pipelines grew apart project by project, so this is the single place
 * where a project's own shape is brought in line — the screens never branch on
 * «which project is this», only on what the data can say (a stage history or
 * just current statuses, adset ids in the CRM or not).
 *
 * A dataset already in the template's shape (Desa) passes through untouched.
 */

/** Lagoon writes Meta's country breakdown as objects, the template as positional rows. */
interface GeoMetaRow {
  date: string
  campaign_id: string
  country: string
  spend: number
  impressions: number
  clicks: number
  leads: number
}

/** Lagoon's CRM: one tab, a «квал» flag per lead and the lead's CURRENT status. */
interface SnapshotCrm {
  source: string
  sheet_id: string
  tab: string
  fetched_at: string
  rows_total: number
  rows_in_window: number
  rows_matched: number
  qual_total: number
  daily: Crm['daily']
  stages?: { date: string; campaign_id: string; stage: string; n: number }[]
  geo: Crm['geo']
  unmatched: Partial<CrmUnmatched>
}

const NO_UNMATCHED: CrmUnmatched = {
  macro: 0,
  unknown_campaign: 0,
  unknown_ad: 0,
  no_utm: 0,
  bad_date: 0,
  out_of_window: 0,
  examples: {},
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalize(raw: any): Dataset {
  const ds = { ...raw }

  if (!ds.geo_daily && Array.isArray(raw.geo_meta)) {
    const countries: string[] = []
    const at = new Map<string, number>()
    ds.geo_daily = (raw.geo_meta as GeoMetaRow[]).map((r): GeoDailyRow => {
      let i = at.get(r.country)
      if (i === undefined) {
        i = countries.length
        countries.push(r.country)
        at.set(r.country, i)
      }
      return [r.date, r.campaign_id, i, r.spend, r.impressions, r.clicks, r.leads]
    })
    ds.geo_countries = countries
    delete ds.geo_meta
  }

  if (raw.crm && !raw.crm.stage_defs) ds.crm = fromSnapshot(raw.crm as SnapshotCrm)
  return ds as Dataset
}

/**
 * The snapshot CRM keeps its statuses as `status` rows (the template's «current
 * status» slot) and gets an empty stage history: no `stage_defs`, so the screens
 * draw the status board instead of a «reached the stage» funnel it cannot back.
 */
function fromSnapshot(c: SnapshotCrm): Crm {
  return {
    source: c.source,
    sheet_id: c.sheet_id,
    tab: c.tab,
    hist_tab: '',
    fetched_at: c.fetched_at,
    hist_fetched_at: null,
    rows_total: c.rows_total,
    rows_in_window: c.rows_in_window,
    rows_matched: c.rows_matched,
    unmatched: { ...NO_UNMATCHED, ...c.unmatched },
    hist_rows_total: 0,
    hist_rows_in_window: 0,
    hist_rows_matched: 0,
    hist_unmatched: NO_UNMATCHED,
    qual_total: c.qual_total,
    daily: c.daily,
    status: (c.stages || []).map((r) => ({ date: r.date, campaign_id: r.campaign_id, status: r.stage, n: r.n })),
    geo: c.geo,
    stage_defs: [],
    stages: [],
    lost: [],
  }
}
