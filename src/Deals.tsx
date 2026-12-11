import type { StageRow, StatusRow } from './lib/data'
import { hasStageHistory, lostTotal, stageFunnel, statusBoard, statusTotals, type DateBasis } from './lib/data'
import { int, moneySmart, pct, plural } from './lib/format'
import { BASIS_HINT, BASIS_LABEL, STAGE_HINT, STATUS_HINT, stageLabel } from './config'
import { C, stageTone, statusTone } from './theme'
import { Chips, Empty, InfoDot, Panel, PanelHead } from './ui'
import type { ScreenProps } from './Shell'

/**
 * The sales funnel below the qualified lead, drawn as the reference's timeline
 * turned on its side: a graphite spine, a curved branch into every stage, the
 * stage itself as a pill with its count in the white disc. The deepest stage a
 * deal actually reached is the one signal-coloured pill on the screen.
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
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <Panel className="p-5 sm:p-7 xl:col-span-8">
        <PanelHead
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

      <div className="flex flex-col gap-4 xl:col-span-4">
        <Panel className="p-5 sm:p-6">
          <PanelHead title="Итог периода" />
          <div className="mt-4 space-y-4">
            <Big label="Квал-лидов" value={int(quals)} />
            {deepest && (
              <Big
                label={`Дошли до этапа «${deepest.label}»`}
                value={int(deepest.n)}
                note={`${pct(deepest.share, 1)} от квалов · ${deepest.cost === null ? '—' : moneySmart(deepest.cost)} за каждого`}
                signal
              />
            )}
            {lost > 0 && (
              <Big
                label="Потеряно"
                value={int(lost)}
                note={quals ? `${pct((lost / quals) * 100, 1)} от квалов периода` : undefined}
                tone={C.ember}
              />
            )}
          </div>
        </Panel>

        <Panel className="p-5 sm:p-6">
          <PanelHead title="К какому дню относить этап" hint={BASIS_HINT} />
          <div className="mt-4">
            <Chips<DateBasis>
              label="Дата этапа"
              value={basis}
              onChange={setBasis}
              options={[
                { value: 'lead', label: BASIS_LABEL.lead },
                { value: 'event', label: BASIS_LABEL.event },
              ]}
            />
          </div>
          <dl className="mt-4 space-y-3 text-[13px] leading-relaxed">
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
          <p className="mt-3 text-[12px] text-stone">
            Переключатель меняет этапы и на «Обзоре», в «Кампаниях» и «Креативах». Расход и лиды он не трогает.
          </p>
        </Panel>
      </div>
    </div>
  )
}

function Big({
  label,
  value,
  note,
  signal = false,
  tone,
}: {
  label: string
  value: string
  note?: string
  signal?: boolean
  tone?: string
}) {
  return (
    <div className={`rounded-[22px] px-4 py-3.5 ${signal ? 'bg-signal' : 'bg-soft'}`}>
      <div className="text-[12px] font-medium text-stone" style={signal ? { color: C.coal } : undefined}>
        {label}
      </div>
      <div className="mt-1 font-display text-[40px] font-medium leading-none tabular" style={{ color: tone || C.coal }}>
        {value}
      </div>
      {note && (
        <div className="mt-1.5 text-[12px] tabular" style={{ color: signal ? C.coal : C.stone }}>
          {note}
        </div>
      )}
    </div>
  )
}

const ROW = 56 // px — row pitch; the spine and the branches are drawn against it

function Ladder({ rows, lost, deepestIdx }: { rows: StageRow[]; lost: number; deepestIdx: number }) {
  const total = rows.length
  const top = Math.max(1, rows[0]?.n || 0)

  return (
    <div className="mt-6">
      <div className="mb-1 hidden items-center gap-4 pl-[52px] text-[11.5px] text-stone md:flex">
        <span className="w-[260px] shrink-0">Этап · дошло</span>
        <span className="flex-1">Доля от квалов</span>
        <span className="w-14 text-right">% кв.</span>
        <span className="w-16 text-right">из пред.</span>
        <span className="w-20 text-right">Цена</span>
      </div>

      <div className="relative">
        {/* spine: from the first branch to the last */}
        <span
          className="absolute left-[18px] w-[1.5px] rounded-full bg-graphite/35"
          style={{ top: 10, height: Math.max(0, (rows.length - 1) * ROW - 8) }}
        />
        <span className="absolute left-[12px] top-[3px] h-[14px] w-[14px] rounded-full bg-graphite ring-4 ring-chalk" />

        {rows.map((r, i) => (
          <StageLine key={r.stage} r={r} total={total} top={top} deepest={i === deepestIdx && i > 0} />
        ))}
        {lost > 0 && <LostLine n={lost} top={top} />}
      </div>
    </div>
  )
}

function Branch() {
  // curved elbow off the spine, the "rounded corner" lines of the reference
  return (
    <span
      className="absolute left-[18px] w-[26px] rounded-bl-[14px] border-b-[1.5px] border-l-[1.5px] border-graphite/35"
      style={{ top: 0, height: ROW / 2 }}
    />
  )
}

function StageLine({ r, total, top, deepest }: { r: StageRow; total: number; top: number; deepest: boolean }) {
  const empty = r.n === 0
  const tone = stageTone(r.depth, total)
  const fill = deepest ? C.signal : tone
  const pill = deepest
    ? 'bg-signal text-coal shadow-[0_10px_26px_-12px_rgba(150,160,20,.9)]'
    : empty
      ? 'bg-transparent text-pebble ring-1 ring-inset ring-hair'
      : 'bg-graphite text-white'

  return (
    <div className="relative flex items-center gap-4 pl-[52px]" style={{ height: ROW }}>
      <Branch />
      <div className={`flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full pl-1.5 pr-4 md:w-[260px] md:flex-none ${pill}`}>
        <span
          className={`grid h-8 min-w-8 place-items-center rounded-full px-1.5 font-display text-[15px] tabular ${
            empty ? 'bg-soft text-pebble' : 'bg-white text-coal'
          }`}
        >
          {int(r.n)}
        </span>
        <span className="truncate text-[13px] font-medium" title={`${r.label} · ${r.stage}`}>
          {r.label}
        </span>
        {deepest && <span className="signal-pulse ml-auto h-2 w-2 shrink-0 rounded-full bg-coal" />}
      </div>

      <div className="hatch hidden h-3.5 flex-1 overflow-hidden rounded-full md:block">
        <div
          className="h-full rounded-full transition-[width] duration-700"
          style={{
            width: `${empty ? 0 : Math.max(1.5, (r.n / top) * 100)}%`,
            background: fill,
            boxShadow: deepest ? `inset 0 0 0 1px ${C.signalDeep}` : undefined,
          }}
        />
      </div>

      <span className="hidden w-14 shrink-0 text-right text-[12.5px] tabular text-stone sm:block">{pct(r.share, 1)}</span>
      <span className="hidden w-16 shrink-0 text-right text-[12.5px] tabular text-stone sm:block">
        {r.conv === null ? '—' : pct(r.conv, 1)}
      </span>
      <span
        className="w-20 shrink-0 text-right font-display text-[16px] tabular"
        style={{ color: r.cost === null ? C.pebble : C.coal }}
      >
        {r.cost === null ? '—' : moneySmart(r.cost)}
      </span>
    </div>
  )
}

function LostLine({ n, top }: { n: number; top: number }) {
  return (
    <div className="relative mt-2 flex items-center gap-4 border-t border-dashed border-hair pl-[52px] pt-2" style={{ height: ROW + 8 }}>
      <div className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full pl-1.5 pr-4 ring-[1.5px] ring-inset ring-ember md:w-[260px] md:flex-none">
        <span className="grid h-8 min-w-8 place-items-center rounded-full bg-ember px-1.5 font-display text-[15px] tabular text-white">
          {int(n)}
        </span>
        <span className="text-[13px] font-medium text-ember">Потеряно</span>
        <InfoDot text="Квал-лиды периода, которые закрылись без продажи: колонка потерь на листе «История статусов»." />
      </div>
      <div className="hatch hidden h-3.5 flex-1 overflow-hidden rounded-full md:block">
        <div className="h-full rounded-full" style={{ width: `${Math.max(1.5, (n / top) * 100)}%`, background: C.ember }} />
      </div>
      <span className="hidden w-14 shrink-0 sm:block" />
      <span className="hidden w-16 shrink-0 sm:block" />
      <span className="w-20 shrink-0" />
    </div>
  )
}

// ------------------------------------------------- current statuses (snapshot) ----

/**
 * For a CRM that keeps only each lead's current status: where the period's leads
 * are now, the pipeline in order, the stopped ones apart. No «reached the stage»
 * column and no price per stage — the snapshot cannot back either; the one price
 * shown is per closed deal.
 */
function StatusDeals({ ds, idx, filters, metrics }: ScreenProps) {
  const board = statusBoard(statusTotals(ds, idx, filters), metrics.spend)
  const won = board.pipeline.find((r) => r.won)
  const lost = board.side.find((r) => r.lost)
  const inWork = board.pipeline.filter((r) => !r.won).reduce((s, r) => s + r.n, 0)
  const stalled = board.side.filter((r) => !r.lost).reduce((s, r) => s + r.n, 0)
  // each group on its own scale: 880 closed leads would flatten the whole pipeline to slivers
  const topPipe = Math.max(1, ...board.pipeline.map((r) => r.n))
  const topSide = Math.max(1, ...board.side.map((r) => r.n))
  const n = board.pipeline.length

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <Panel className="p-5 sm:p-7 xl:col-span-8">
        <PanelHead
          title="Где сейчас лиды"
          hint={STATUS_HINT}
          sub={`${int(board.total)} ${plural(board.total, 'лид', 'лида', 'лидов')} в CRM за период · текущий статус, по дате заявки`}
        />
        {board.total === 0 ? (
          <Empty>За период в CRM нет лидов со статусом.</Empty>
        ) : (
          <div className="mt-6">
            <div className="mb-1 hidden items-center gap-4 text-[11.5px] text-stone md:flex">
              <span className="w-[260px] shrink-0">Статус · лидов</span>
              <span className="flex-1">Сравнение внутри группы</span>
              <span className="w-14 text-right">%</span>
              <span className="w-24 text-right">Цена сделки</span>
            </div>
            <GroupHead label="В воронке" n={inWork + (won?.n || 0)} />
            {board.pipeline.map((r, i) => (
              <StatusLine key={r.status} r={r} top={topPipe} tone={statusTone(r, i, n, false)} />
            ))}
            {board.side.length > 0 && (
              <>
                <GroupHead label="Остановились" n={stalled + (lost?.n || 0)} className="mt-4 border-t border-dashed border-hair pt-4" />
                {board.side.map((r, i) => (
                  <StatusLine key={r.status} r={r} top={topSide} tone={statusTone(r, i, 0, true)} side />
                ))}
              </>
            )}
          </div>
        )}
      </Panel>

      <div className="flex flex-col gap-4 xl:col-span-4">
        <Panel className="p-5 sm:p-6">
          <PanelHead title="Итог периода" />
          <div className="mt-4 space-y-4">
            <Big
              label="Лидов в CRM"
              value={int(board.total)}
              note={
                metrics.qual_leads !== null
                  ? `из них квалов ${int(metrics.qual_leads)} · ${pct(metrics.qual_rate || 0, 1)}`
                  : undefined
              }
            />
            <Big
              label="Сделок"
              value={int(won?.n || 0)}
              note={won?.cost ? `${moneySmart(won.cost)} за сделку: весь расход периода / сделки` : 'за период сделок пока нет'}
              signal={!!won?.n}
            />
            <Big label="Ещё в работе" value={int(inWork)} note={board.total ? `${pct((inWork / board.total) * 100, 1)} лидов периода` : undefined} />
            {lost && lost.n > 0 && (
              <Big label="Закрыто, спам" value={int(lost.n)} note={`${pct(lost.share, 1)} лидов периода`} tone={C.ember} />
            )}
          </div>
        </Panel>
      </div>
    </div>
  )
}

function GroupHead({ label, n, className = '' }: { label: string; n: number; className?: string }) {
  return (
    <div className={`flex items-center gap-2 pb-1 text-[12px] font-bold text-stone ${className}`}>
      {label}
      <span className="rounded-full bg-soft px-2 py-px text-[11px] tabular text-coal">{int(n)}</span>
    </div>
  )
}

function StatusLine({ r, top, tone, side = false }: { r: StatusRow; top: number; tone: string; side?: boolean }) {
  const empty = r.n === 0
  const pill =
    r.won && !empty
      ? 'bg-signal text-coal shadow-[0_10px_26px_-12px_rgba(150,160,20,.9)]'
      : empty
        ? 'bg-transparent text-pebble ring-1 ring-inset ring-hair'
        : r.lost
          ? 'text-ember ring-[1.5px] ring-inset ring-ember'
          : side
            ? 'bg-soft text-coal'
            : 'bg-graphite text-white'
  const disc = empty ? 'bg-soft text-pebble' : r.lost ? 'bg-ember text-white' : 'bg-white text-coal'
  return (
    <div className="flex items-center gap-4" style={{ height: 52 }}>
      <div className={`flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full pl-1.5 pr-4 md:w-[260px] md:flex-none ${pill}`}>
        <span className={`grid h-8 min-w-8 place-items-center rounded-full px-1.5 font-display text-[15px] tabular ${disc}`}>
          {int(r.n)}
        </span>
        <span className="truncate text-[13px] font-medium" title={r.status}>
          {r.label}
        </span>
      </div>
      <div className="hatch hidden h-3.5 flex-1 overflow-hidden rounded-full md:block">
        <div
          className="h-full rounded-full transition-[width] duration-700"
          style={{
            width: `${empty ? 0 : Math.max(1.5, (r.n / top) * 100)}%`,
            background: tone,
            boxShadow: r.won ? `inset 0 0 0 1px ${C.signalDeep}` : undefined,
          }}
        />
      </div>
      <span className="w-14 shrink-0 text-right text-[12.5px] tabular text-stone">{pct(r.share, 1)}</span>
      <span
        className="w-24 shrink-0 text-right font-display text-[16px] tabular"
        style={{ color: r.cost === null ? C.pebble : C.coal }}
      >
        {r.cost === null ? (r.won ? '—' : '') : moneySmart(r.cost)}
      </span>
    </div>
  )
}
