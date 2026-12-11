#!/usr/bin/env node
/**
 * The Reef dashboard — CRM layer from the website-leads Google Sheet.
 *
 * Runs AFTER fetch-meta.mjs: reads the plaintext dataset, pulls the «Leads» tab
 * of «The Reef · Website leads» (filled by the landing page via Apps Script),
 * joins it onto the Meta data and writes the `crm` block back into the same file.
 *
 * ── How the join works ───────────────────────────────────────────────────────
 * The ads carry Meta's URL macros, and the landing page stores them per lead:
 *
 *   utm_id       = {{campaign.id}}  → only inside the «Landing page» URL
 *   utm_campaign = campaign name    → own column, fallback join key
 *   utm_term     = {{adset.id}}     → own column
 *   utm_content  = the ad name      → own column
 *
 * The campaign id comes first because it survives renames; the name is the
 * fallback. Adset ids let the UI show quals per adset and per adset|ad.
 *
 * ── What counts as a qual ────────────────────────────────────────────────────
 * The sheet keeps only the CURRENT status of a lead. «Qualified» is set by the
 * «✅ Qualified lead» button in Telegram; the manager may later move the lead on
 * to «Meeting / presentation» or «Reserved». Those leads were qualified first,
 * so all three statuses count as a qual (QUAL_STATUSES).
 *
 * ── Dates and countries ──────────────────────────────────────────────────────
 * The sheet logs Zanzibar time (UTC+3); Meta reports in the account timezone
 * (Europe/Kiev). Each lead is moved to the account timezone before it is put on
 * a day, so a lead at 00:30 Zanzibar lands on the same day as the click.
 * Country = «IP country & city» (where the visitor was, like Meta's impression
 * country), falling back to «Phone country» when the IP lookup is empty.
 *
 * The tab is readable by link, so this is a plain gviz CSV fetch — no OAuth.
 * That also means the sheet id is a key to the leads' personal data: it lives
 * only in the SHEET_ID secret (masked in the public Actions log), never in this
 * public repository, and the script does not print it.
 * Columns are looked up BY HEADER NAME: the Apps Script inserts columns
 * (Manager, 10.12.2026), and index addressing would silently shift.
 *
 * Personal data (name, phone, email, IP, comments) is never read into the
 * dataset — only dates, statuses, UTMs and countries leave this script.
 *
 * No npm deps — Node 18+ global fetch only.
 */

import { promises as fs } from 'node:fs'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ruFromIso } from './countries.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DATA_FILE = process.env.DATA_FILE || path.join(ROOT, '.data', 'latest.json')

// ---------------------------------------------------------------- config ----
const SHEET_ID = process.env.SHEET_ID || ''
const SHEET_TAB = process.env.SHEET_TAB || 'Leads'
/** Statuses that mean «this lead was qualified» (see the header comment). */
const QUAL_STATUSES = ['Qualified', 'Meeting / presentation', 'Reserved']
/** Hours the sheet's clock is ahead of UTC («Date (Zanzibar, UTC+3)»). */
const SHEET_UTC_OFFSET = 3

/** Header name → key. A missing header fails the run loudly. */
const HEADERS = {
  date: /^Date\b/,
  status: /^Status$/,
  utm_campaign: /^utm_campaign$/,
  utm_content: /^utm_content$/,
  utm_term: /^utm_term$/,
  landing: /^Landing page$/,
  phone_country: /^Phone country$/,
  ip_country: /^IP country & city$/,
}

// ------------------------------------------------------------- utilities ----
/** RFC4180-ish CSV parser: handles quoted fields, escaped quotes and embedded newlines. */
function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else inQuotes = false
      } else field += c
    } else if (c === '"') inQuotes = true
    else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += c
  }
  if (field.length || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

const cell = (row, i) => (i < 0 || row[i] === undefined ? '' : String(row[i]).trim())
const norm = (s) => String(s || '').trim().toLowerCase()
const looksLikeId = (s) => /^\d{10,}$/.test(String(s || '').trim())

/** Pull one query parameter out of a landing URL, tolerating malformed URLs. */
function queryParam(url, key) {
  const raw = String(url || '')
  if (!raw) return ''
  const m = new RegExp(`[?&#]${key}=([^&#]*)`, 'i').exec(raw)
  if (!m) return ''
  try {
    return decodeURIComponent(m[1].replace(/\+/g, ' ')).trim()
  } catch {
    return m[1].trim()
  }
}

/**
 * "08.12.2026 1:43:40" (sheet clock, UTC+3) → "2026-12-07" in the account
 * timezone. Returns null on anything that is not a date.
 */
function makeDayOf(timeZone) {
  let fmt
  try {
    fmt = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
  } catch {
    fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit' })
  }
  return (raw) => {
    const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(String(raw).trim())
    if (!m) return null
    const [, d, mo, y, h = '0', mi = '0', s = '0'] = m
    const utc = Date.UTC(+y, +mo - 1, +d, +h - SHEET_UTC_OFFSET, +mi, +s)
    return fmt.format(new Date(utc)) // en-CA formats as YYYY-MM-DD
  }
}

/** "GB, London" → "GB"; "US" → "US"; anything else → "". */
function isoOf(raw) {
  const m = /^([A-Z]{2})\b/.exec(String(raw || '').trim())
  return m ? m[1] : ''
}

function bump(map, key, qual) {
  let v = map.get(key)
  if (!v) {
    v = { leads: 0, qual: 0 }
    map.set(key, v)
  }
  v.leads++
  if (qual) v.qual++
}

// ------------------------------------------------------------------- main ---
async function main() {
  if (!SHEET_ID) throw new Error('SHEET_ID env is required (repository secret)')
  if (!existsSync(DATA_FILE)) throw new Error(`${DATA_FILE} not found — run fetch-meta.mjs first`)
  const ds = JSON.parse(await fs.readFile(DATA_FILE, 'utf8'))
  const dayOf = makeDayOf(ds.account?.timezone || 'Europe/Kyiv')

  const url =
    `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv` +
    `&sheet=${encodeURIComponent(SHEET_TAB)}`
  console.log(`▶ CRM sheet · tab "${SHEET_TAB}"`)
  const res = await fetch(url, { redirect: 'follow' })
  if (!res.ok) {
    throw new Error(
      `sheet fetch failed: HTTP ${res.status}. ` +
        'If link sharing was turned off, switch to a service account + Sheets API.',
    )
  }
  const rows = parseCsv(await res.text()).filter((r) => r.some((c) => String(c).trim() !== ''))
  if (!rows.length) throw new Error('sheet returned no rows')

  // gviz does NOT 404 on a wrong tab name — it serves the first tab instead, so
  // every header we rely on must be found, or the run stops here.
  const hdr = rows[0].map((h) => String(h).trim())
  const COL = {}
  const missing = []
  for (const [key, re] of Object.entries(HEADERS)) {
    COL[key] = hdr.findIndex((h) => re.test(h))
    if (COL[key] < 0) missing.push(`${key} (${re})`)
  }
  if (missing.length) {
    console.error(`✖ headers not found: ${missing.join(', ')}`)
    console.error(`  got: ${hdr.join(' | ')}`)
    throw new Error('CRM header validation failed — wrong tab, or the sheet layout changed')
  }
  const body = rows.slice(1)
  console.log(`  ${body.length} data rows`)

  // ---- lookups from the Meta side -------------------------------------------
  const campById = new Map(ds.campaigns.map((c) => [c.id, c]))
  const campByName = new Map(ds.campaigns.map((c) => [norm(c.name), c]))
  const adsetById = new Map(ds.adsets.map((s) => [s.id, s]))
  const adById = new Map(ds.ads.map((a) => [a.id, a]))
  const adsByCampaign = new Map() // campaign_id -> (normalised ad name -> ad name)
  for (const a of ds.ads) {
    let m = adsByCampaign.get(a.campaign_id)
    if (!m) adsByCampaign.set(a.campaign_id, (m = new Map()))
    if (!m.has(norm(a.name))) m.set(norm(a.name), a.name)
  }
  function resolveAd(raw, campaignId) {
    const v = String(raw || '').trim()
    if (!v) return null
    const byName = adsByCampaign.get(campaignId)
    if (!byName) return null
    const direct = byName.get(norm(v))
    if (direct) return direct
    if (looksLikeId(v)) {
      const ad = adById.get(v)
      return ad && ad.campaign_id === campaignId ? ad.name : null
    }
    return null
  }

  const MIN = ds.date_min
  const MAX = ds.date_max
  const qualSet = new Set(QUAL_STATUSES.map(norm))

  // ---- aggregate -------------------------------------------------------------
  const daily = new Map() // `${date}|${campaign_id}|${adset_id}|${ad_key}` -> {leads,qual}
  const stages = new Map() // `${date}|${campaign_id}|${status}` -> n
  const geo = new Map() // `${date}|${campaign_id}|${iso}` -> {leads,qual}
  const unmatched = {
    unknown_campaign: 0,
    unknown_ad: 0,
    macro: 0,
    no_utm: 0, // test rows and visitors who came without the ad's UTM
    bad_date: 0,
    out_of_window: 0,
    unknown_country: 0,
    examples: {},
  }
  const noteExample = (bucket, value) => {
    const arr = (unmatched.examples[bucket] ||= [])
    if (value && arr.length < 5 && !arr.includes(value)) arr.push(value)
  }

  let inWindow = 0
  let matched = 0
  let qualTotal = 0
  let adResolved = 0
  let adsetResolved = 0
  const isoSeen = new Set()

  for (const r of body) {
    const iso = dayOf(cell(r, COL.date))
    if (!iso) {
      unmatched.bad_date++
      continue
    }
    if (iso < MIN || iso > MAX) {
      unmatched.out_of_window++
      continue
    }
    inWindow++

    const landing = cell(r, COL.landing)
    const rawCampId = queryParam(landing, 'utm_id')
    const rawCampName = cell(r, COL.utm_campaign) || queryParam(landing, 'utm_campaign')
    const status = cell(r, COL.status) || 'New'
    const isQual = qualSet.has(norm(status))

    if (!rawCampId && !rawCampName) {
      unmatched.no_utm++
      continue
    }
    if (rawCampId.includes('{{') || rawCampName.includes('{{')) {
      unmatched.macro++
      noteExample('macro', rawCampId || rawCampName)
      continue
    }
    const camp = campById.get(rawCampId) || campByName.get(norm(rawCampName))
    if (!camp) {
      unmatched.unknown_campaign++
      noteExample('unknown_campaign', rawCampName || rawCampId)
      continue
    }

    const rawAdset = cell(r, COL.utm_term) || queryParam(landing, 'utm_term')
    const adset = adsetById.get(rawAdset)
    const adsetKey = adset && adset.campaign_id === camp.id ? adset.id : ''
    if (adsetKey) adsetResolved++

    const rawAd = cell(r, COL.utm_content) || queryParam(landing, 'utm_content')
    const adKey = resolveAd(rawAd, camp.id)
    if (adKey) adResolved++
    else {
      unmatched.unknown_ad++
      noteExample('unknown_ad', rawAd || '(пусто)')
    }

    matched++
    if (isQual) qualTotal++
    bump(daily, `${iso}|${camp.id}|${adsetKey}|${adKey || ''}`, isQual)

    const sk = `${iso}|${camp.id}|${status}`
    stages.set(sk, (stages.get(sk) || 0) + 1)

    const country = isoOf(cell(r, COL.ip_country)) || isoOf(cell(r, COL.phone_country))
    if (country) {
      isoSeen.add(country)
      bump(geo, `${iso}|${camp.id}|${country}`, isQual)
    } else {
      unmatched.unknown_country++
      noteExample('unknown_country', cell(r, COL.ip_country) || cell(r, COL.phone_country) || '(пусто)')
    }
  }

  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)
  ds.crm = {
    source: 'google_sheets',
    sheet_id: '', // kept out of the dataset too: the id opens the leads' personal data
    tab: SHEET_TAB,
    fetched_at: new Date().toISOString(),
    qual_value: QUAL_STATUSES.join(' / '),
    rows_total: body.length,
    rows_in_window: inWindow,
    rows_matched: matched,
    qual_total: qualTotal,
    ads_resolved: adResolved,
    adsets_resolved: adsetResolved,
    daily: [...daily.entries()]
      .map(([k, v]) => {
        const [date, campaign_id, adset_id, ad_key] = k.split('|')
        return { date, campaign_id, adset_id: adset_id || null, ad_key: ad_key || null, leads: v.leads, qual: v.qual }
      })
      .sort(byDate),
    // the CURRENT status of each lead, by the day the lead came in (adapt.ts → crm.status)
    stages: [...stages.entries()]
      .map(([k, n]) => {
        const [date, campaign_id, stage] = k.split('|')
        return { date, campaign_id, stage, n }
      })
      .sort(byDate),
    geo: [...geo.entries()]
      .map(([k, v]) => {
        const [date, campaign_id, country] = k.split('|')
        return { date, campaign_id, country, leads: v.leads, qual: v.qual }
      })
      .sort(byDate),
    unmatched,
  }
  ds.country_names = { ...(ds.country_names || {}) }
  for (const iso of isoSeen) if (!ds.country_names[iso]) ds.country_names[iso] = ruFromIso(iso)

  await fs.writeFile(DATA_FILE, JSON.stringify(ds, null, 2))
  console.log(`✔ Wrote crm block into ${path.basename(DATA_FILE)}`)

  // ---- cross-check -----------------------------------------------------------
  const metaLeads = ds.daily.reduce((s, r) => s + r.leads, 0)
  const metaSpend = ds.daily.reduce((s, r) => s + r.spend, 0)
  const rate = metaLeads ? (matched / metaLeads) * 100 : 0
  const statusCount = {}
  for (const s of ds.crm.stages) statusCount[s.stage] = (statusCount[s.stage] || 0) + s.n
  console.log('\n──── CRM cross-check ────')
  console.log(`  window            ${MIN} → ${MAX}`)
  console.log(`  rows in window    ${inWindow}`)
  console.log(`  matched to Meta   ${matched}  (${rate.toFixed(1)}% of ${metaLeads} Meta leads)`)
  console.log(`  ad resolved       ${adResolved}/${matched} · adset resolved ${adsetResolved}/${matched}`)
  console.log(`  qualified         ${qualTotal}  (${matched ? ((qualTotal / matched) * 100).toFixed(1) : 0}% of matched)`)
  console.log(`  CPQL              $${qualTotal ? (metaSpend / qualTotal).toFixed(2) : '—'}`)
  console.log(`  statuses          ${Object.entries(statusCount).map(([k, v]) => `${k} ${v}`).join(' · ')}`)
  console.log(
    `  unmatched         macro ${unmatched.macro} · unknown campaign ${unmatched.unknown_campaign} · ` +
      `unknown ad ${unmatched.unknown_ad} · no utm ${unmatched.no_utm} · out of window ${unmatched.out_of_window} · ` +
      `no country ${unmatched.unknown_country}`,
  )
  for (const [k, v] of Object.entries(unmatched.examples)) console.log(`    ${k}: ${v.join(' , ')}`)

  // Structural guards — real breakage, not day-to-day drift.
  if (!inWindow) throw new Error('no CRM rows inside the dashboard window — check MIN_DATE / tab')
  if (metaLeads >= 10 && rate < 50) {
    throw new Error(`CRM match rate ${rate.toFixed(1)}% is below the 50% floor — UTM join likely broken`)
  }
}

main().catch((e) => {
  console.error('✖ CRM pipeline failed:', e.message)
  process.exit(1)
})
