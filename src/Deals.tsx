import type { StageRow, StatusRow } from './lib/data'
import { hasStageHistory, lostTotal, stageFunnel, statusBoard, statusTotals, type DateBasis } from './lib/data'
import { int, moneySmart, pct, plural } from './lib/format'
import { BASIS_HINT, BASIS_LABEL, QUAL_HINT, STAGE_HINT, STATUS_HINT, stageLabel } from './config'
import { C, M, STATUS, inkOn, stageTone, statusTone } from './theme'
import { Chips, Empty, Icon, InfoDot, Kv, Panel, PanelHead, Pill, Track } from './ui'
import type { ScreenProps } from './Shell'

/**
 * The sales funnel below the qualified lead, as the finance page draws its
 * spending groups: one row per stage with its count, share and price, and a
 * track underneath. The deepest stage a deal actually reached is the one row
 * marked in violet.
 */
export default function Deals(props: ScreenProps) {
  return hasStageHistory(props.ds) ? <StageDeals {...props} /> : <StatusDeals {...props} />
}

function StageDeals({ ds, idx, filters, metrics, basis, setBasis }: ScreenProps) {
  const funnel = stageFunnel(ds, idx, filters, basis, metrics.spend, stageLabel)
  const lost = lostTotal(ds, idx, filters, basis)
  const quals = funnel[0]?.n || 0
  const deepestIdx = funnel.reduce((acc, r, i) => (r.n > 0 ? i : acc), -1)
  const deepest = deepestIdx > 0 ? funnel[deepestIdx] : null

  return (
    <div className="@container">
      <div className="grid gap-[18px] @[880px]:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Panel className="grid content-start gap-4 px-5 py-[18px]">
          <PanelHead
            icon="deals"
            title="Этапы сделки"
            hint={STAGE_HINT}
            sub={`${int(quals)} ${plural(quals, 'квал-лид', 'квал-лида', 'квал-лидов')} за период · ${BASIS_LABEL[basis]}`}
          />
          {funnel.length === 0 ? (
            <Empty>В выгрузке CRM нет этапов воронки — проверьте лист «История статусов».</Empty>
          ) : (
            <Ladder rows={funnel} lost={lost} deepestIdx={deepestIdx} />
          )}
        </Panel>

        <div className="grid content-start gap-[18px]">
          <Panel className="grid content-start gap-3.5 px-5 py-[18px]">
            <PanelHead icon="flag" title="Итог периода" />
            <div className="grid gap-2.5">
              <Kv label="Квал-лидов" value={<span className="text-[28px]">{int(quals)}</span>} />
              {deepest && (
                <Kv
                  label={`Дошли до этапа «${deepest.label}»`}
                  value={<span className="text-[28px]">{int(deepest.n)}</span>}
                  sub={`${pct(deepest.share, 1)} от квалов · ${deepest.cost === null ? '—' : moneySmart(deepest.cost)} за каждого`}
                  style={{ background: M.qual.soft, borderColor: 'transparent' }}
                />
              )}
              {lost > 0 && (
                <Kv
                  label="Потеряно"
                  value={<span className="text-[28px]" style={{ color: STATUS.bad.fg }}>{int(lost)}</span>}
                  sub={quals ? `${pct((lost / quals) * 100, 1)} от квалов периода` : undefined}
                />
              )}
            </div>
          </Panel>

          <Panel className="grid content-start gap-3.5 px-5 py-[18px]">
            <PanelHead icon="calendar" title="К какому дню относить этап" hint={BASIS_HINT} />
            <Chips<DateBasis>
              label="Дата этапа"
              className="justify-self-start"
              value={basis}
              onChange={setBasis}
              options={[
                { value: 'lead', label: BASIS_LABEL.lead },
                { value: 'event', label: BASIS_LABEL.event },
              ]}
            />
            <dl className="grid gap-3 text-[13px] leading-relaxed">
              <div className={basis === 'lead' ? 'text-coal' : 'text-stone'}>
                <dt className="font-semibold">По дате заявки</dt>
                <dd>
                  Этап засчитан в день, когда лид оставил заявку. Расход и результат — про одних людей, поэтому цена
                  этапа честная. Последние дни всегда недосчитаны. Подходит для оценки закупки.
                </dd>
              </div>
              <div className={basis === 'event' ? 'text-coal' : 'text-stone'}>
                <dt className="font-semibold">По дате этапа</dt>
                <dd>
                  Этап засчитан в день, когда он случился. Виден темп отдела продаж, но в короткий период попадают
                  сделки по старым заявкам, и цена этапа занижена.
                </dd>
              </div>
            </dl>
            <p className="rounded-[10px] border border-hair bg-soft px-3 py-2.5 text-[12.5px] text-stone">
              Переключатель меняет этапы и на «Обзоре», в «Кампаниях» и «Креативах». Расход и лиды он не трогает.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  )
}

function Ladder({ rows, lost, deepestIdx }: { rows: StageRow[]; lost: number; deepestIdx: number }) {
  const total = rows.length
  const top = Math.max(1, rows[0]?.n || 0)

  return (
    <div>
      <div className="hidden grid-cols-[minmax(0,1fr)_64px_72px_84px] gap-3 border-b border-hair px-2 pb-2 text-[12px] font-[560] text-stone sm:grid">
        <span>Этап · дошло</span>
        <span className="text-right">% квалов</span>
        <span className="text-right">из пред.</span>
        <span className="text-right">Цена</span>
      </div>
      <div className="grid gap-0.5 pt-1">
        {rows.map((r, i) => (
          <StageLine key={r.stage} r={r} total={total} top={top} deepest={i === deepestIdx && i > 0} />
        ))}
        {lost > 0 && <LostLine n={lost} top={top} />}
      </div>
    </div>
  )
}

function StageLine({ r, total, top, deepest }: { r: StageRow; total: number; top: number; deepest: boolean }) {
  const empty = r.n === 0
  const tone = deepest ? C.qual : stageTone(r.depth, total)
  return (
    <div
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-[9px] px-2 py-2 sm:grid-cols-[minmax(0,1fr)_64px_72px_84px] ${
        deepest ? 'bg-[#f0edfd]' : 'hover:bg-soft'
      } ${empty ? 'opacity-55' : ''}`}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          className="tabular grid h-7 min-w-9 place-items-center rounded-[7px] px-1.5 text-[13px] font-[640] tracking-[-0.01em]"
          style={empty ? { background: C.soft, color: C.pebble } : { background: tone, color: inkOn(tone) }}
        >
          {int(r.n)}
        </span>
        <span className="truncate text-[13.5px] font-[560] text-coal" title={`${r.label} · ${r.stage}`}>
          {r.label}
        </span>
        {deepest && <Pill tone="save">самый глубокий</Pill>}
      </span>
      <span className="tabular hidden text-right text-[12.5px] text-stone sm:block">{pct(r.share, 1)}</span>
      <span className="tabular hidden text-right text-[12.5px] text-stone sm:block">{r.conv === null ? '—' : pct(r.conv, 1)}</span>
      <span className="tabular text-right text-[14px] font-semibold" style={{ color: r.cost === null ? C.pebble : C.coal }}>
        {r.cost === null ? '—' : moneySmart(r.cost)}
      </span>
      <Track className="col-span-full" value={empty ? 0 : Math.max(1.5, (r.n / top) * 100)} max={100} color={tone} />
    </div>
  )
}

function LostLine({ n, top }: { n: number; top: number }) {
  return (
    <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-t border-dashed border-hair2 px-2 pt-3 sm:grid-cols-[minmax(0,1fr)_64px_72px_84px]">
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="tabular grid h-7 min-w-9 place-items-center rounded-[7px] px-1.5 text-[13px] font-[640]" style={{ background: STATUS.bad.bg, color: STATUS.bad.fg }}>
          {int(n)}
        </span>
        <span className="text-[13.5px] font-[560]" style={{ color: STATUS.bad.fg }}>
          Потеряно
        </span>
        <InfoDot text="Квал-лиды периода, которые закрылись без продажи: колонка потерь на листе «История статусов»." />
      </span>
      <span className="hidden sm:block" />
      <span className="hidden sm:block" />
      <span className="text-right">
        <Icon name="close" size={13} className="ml-auto text-pebble" />
      </span>
      <Track className="col-span-full" value={Math.max(1.5, (n / top) * 100)} max={100} color={C.ember} />
    </div>
  )
}

// ------------------------------------------------- current statuses (snapshot) ----

/**
 * For a CRM that keeps only each lead's current status: where the period's leads
 * are now, the pipeline in order, the stopped ones apart. No «reached the stage»
 * column and no price per stage — the snapshot cannot back either; the one price
 * shown is per closed deal. Drawn like the stage ladder: a row per status with
 * its count, share and a track; the won deal is the one row marked in violet.
 */
function StatusDeals({ ds, idx, filters, metrics }: ScreenProps) {
  const board = statusBoard(statusTotals(ds, idx, filters), metrics.spend)
  const won = board.pipeline.find((r) => r.won)
  const lost = board.side.find((r) => r.lost)
  const inWork = board.pipeline.filter((r) => !r.won).reduce((s, r) => s + r.n, 0)
  const stalled = board.side.reduce((s, r) => s + r.n, 0)
  // each group on its own scale: a pile of closed leads would flatten the pipeline to slivers
  const topPipe = Math.max(1, ...board.pipeline.map((r) => r.n))
  const topSide = Math.max(1, ...board.side.map((r) => r.n))
  const n = board.pipeline.length

  // DOM order is the phone order (list, summary, explainer); from 880px the
  // summary moves to the right column and the explainer sits under the list.
  return (
    <div className="@container">
      <div className="grid items-start gap-[18px] @[880px]:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Panel className="grid content-start gap-4 px-5 py-[18px] @[880px]:col-start-1 @[880px]:row-start-1">
          <PanelHead
            icon="deals"
            title="Где сейчас лиды"
            hint={STATUS_HINT}
            sub={`${int(board.total)} ${plural(board.total, 'лид', 'лида', 'лидов')} в CRM за период · текущий статус, по дате заявки`}
          />
          {board.total === 0 ? (
            <Empty>За период в CRM нет лидов со статусом.</Empty>
          ) : (
            <div>
              <div className="hidden grid-cols-[minmax(0,1fr)_72px_96px] gap-3 border-b border-hair px-2 pb-2 text-[12px] font-[560] text-stone sm:grid">
                <span>Статус · лидов</span>
                <span className="text-right">% лидов</span>
                <span className="text-right">Цена сделки</span>
              </div>
              <GroupHead label="В воронке" n={inWork + (won?.n || 0)} />
              <div className="grid gap-0.5">
                {board.pipeline.map((r, i) => (
                  <StatusLine key={r.status} r={r} top={topPipe} tone={statusTone(r, i, n, false)} />
                ))}
              </div>
              {board.side.length > 0 && (
                <>
                  <GroupHead label="Остановились" n={stalled} className="mt-2 border-t border-dashed border-hair2 pt-3" />
                  <div className="grid gap-0.5">
                    {board.side.map((r, i) => (
                      <StatusLine key={r.status} r={r} top={topSide} tone={statusTone(r, i, 0, true)} />
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </Panel>
        <Panel className="grid content-start gap-3.5 self-start px-5 py-[18px] @[880px]:col-start-2 @[880px]:row-span-2 @[880px]:row-start-1">
          <PanelHead icon="flag" title="Итог периода" />
          <div className="grid gap-2.5">
            <Kv
              label="Лидов в CRM"
              value={<span className="text-[28px]">{int(board.total)}</span>}
              sub={
                metrics.qual_leads !== null
                  ? `из них квал-лидов ${int(metrics.qual_leads)} · ${pct(metrics.qual_rate || 0, 1)}`
                  : undefined
              }
            />
            <Kv
              label={won ? `Сделок · «${won.label}»` : 'Сделок'}
              value={<span className="text-[28px]">{int(won?.n || 0)}</span>}
              sub={won?.cost ? `${moneySmart(won.cost)} за сделку: весь расход периода / сделки` : 'за период сделок пока нет'}
              style={won?.n ? { background: M.qual.soft, borderColor: 'transparent' } : undefined}
            />
            <Kv
              label="Ещё в работе"
              value={<span className="text-[28px]">{int(inWork)}</span>}
              sub={board.total ? `${pct((inWork / board.total) * 100, 1)} лидов периода` : undefined}
            />
            {lost && lost.n > 0 && (
              <Kv
                label={`Закрыто · «${lost.label}»`}
                value={<span className="text-[28px]" style={{ color: STATUS.bad.fg }}>{int(lost.n)}</span>}
                sub={`${pct(lost.share, 1)} лидов периода`}
              />
            )}
          </div>
        </Panel>
        <Panel className="grid content-start gap-3 px-5 py-[18px] @[880px]:col-start-1 @[880px]:row-start-2">
          <PanelHead icon="info" title="Как читать статусы" />
          <dl className="grid gap-3 text-[13px] leading-relaxed text-ink2">
            <div>
              <dt className="font-semibold text-coal">Только текущий статус</dt>
              <dd>
                Таблица помнит, где заявка сейчас, а не путь до этого. Лид, которого вчера квалифицировали, а сегодня
                забронировали, стоит только в «Бронь». Поэтому цена есть только у сделки.
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-coal">Квал-лиды на плитках</dt>
              <dd>{QUAL_HINT}</dd>
            </div>
          </dl>
          <p className="rounded-[10px] border border-hair bg-soft px-3 py-2.5 text-[12.5px] text-stone">
            Лиды отнесены к дню заявки: статусы последних дней ещё будут меняться.
          </p>
        </Panel>
      </div>
    </div>
  )
}

function GroupHead({ label, n, className = '' }: { label: string; n: number; className?: string }) {
  return (
    <div className={`flex items-center gap-2 px-2 pb-1.5 pt-2.5 text-[12.5px] font-[560] text-stone ${className}`}>
      {label}
      <Pill tone="mute" className="tabular">
        {int(n)}
      </Pill>
    </div>
  )
}

function StatusLine({ r, top, tone }: { r: StatusRow; top: number; tone: string }) {
  const empty = r.n === 0
  const mark = r.won && !empty
  return (
    <div
      className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-[9px] px-2 py-2 sm:grid-cols-[minmax(0,1fr)_72px_96px] ${
        mark ? 'bg-[#f0edfd]' : 'hover:bg-soft'
      } ${empty ? 'opacity-55' : ''}`}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          className="tabular grid h-7 min-w-9 place-items-center rounded-[7px] px-1.5 text-[13px] font-[640] tracking-[-0.01em]"
          style={
            empty
              ? { background: C.soft, color: C.pebble }
              : r.lost
                ? { background: STATUS.bad.bg, color: STATUS.bad.fg }
                : { background: tone, color: inkOn(tone) }
          }
        >
          {int(r.n)}
        </span>
        <span
          className="truncate text-[13.5px] font-[560]"
          style={{ color: r.lost && !empty ? STATUS.bad.fg : C.coal }}
          title={r.label === r.status ? r.status : `${r.label} · ${r.status}`}
        >
          {r.label}
        </span>
        {mark && <Pill tone="save">сделка</Pill>}
      </span>
      <span className="tabular hidden text-right text-[12.5px] text-stone sm:block">{pct(r.share, 1)}</span>
      <span className="tabular text-right text-[14px] font-semibold" style={{ color: r.cost === null ? C.pebble : C.coal }}>
        {r.cost !== null ? moneySmart(r.cost) : r.won ? '—' : <span className="text-[12.5px] font-normal sm:hidden">{pct(r.share, 1)}</span>}
      </span>
      <Track className="col-span-full" value={empty ? 0 : Math.max(1.5, (r.n / top) * 100)} max={100} color={r.lost ? C.ember : tone} />
    </div>
  )
}
