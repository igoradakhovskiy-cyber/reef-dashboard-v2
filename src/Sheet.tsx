import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Spring, project, reducedMotion, rubberband } from './lib/spring'

const PHONE = '(max-width: 639.98px)'
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

/**
 * The one modal surface of the dashboard.
 *
 * Wide screens: a card that grows out of the thing that was clicked (`from`) and
 * goes back into it. Phones: a bottom sheet that follows the finger one to one,
 * can be caught halfway, and closes when the flick was heading for the bottom.
 * With reduced motion both only cross-fade.
 *
 * Portalled: the screen wrapper animates `transform`, which would otherwise become
 * the containing block of this fixed overlay and trap it inside the screen.
 */
export function Sheet({
  label,
  head,
  from,
  request,
  onClose,
  children,
}: {
  label: string
  /** phones only: stays put above the scrolling part, so the way out is always on screen */
  head: (close: () => void) => ReactNode
  from?: HTMLElement | null
  /** changes on every click that asks for this sheet: a leaving sheet turns back */
  request?: unknown
  onClose: () => void
  children: (close: () => void) => ReactNode
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const scrim = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const grip = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const closeRef = useRef<() => void>(() => {})
  const reopenRef = useRef<() => void>(() => {})
  const done = useRef(onClose)
  done.current = onClose

  useLayoutEffect(() => {
    const box = wrap.current!
    const el = panel.current!
    const veil = scrim.current!
    const handle = grip.current!
    const body = scroller.current!
    const page = document.getElementById('root')
    const mq = matchMedia(PHONE)
    const calm = reducedMotion()
    let closing = false
    let locked = false

    const height = () => el.offsetHeight || window.innerHeight

    // y: how far down the sheet is, px. p: presence of the card, 0…1.
    const paint = () => {
      const slide = mq.matches && y.value !== 0 ? `translate3d(0,${y.value}px,0)` : 'none'
      if (mq.matches && !calm) {
        el.style.transform = slide
        el.style.opacity = '1'
        veil.style.opacity = String(clamp01(1 - y.value / height()))
        return
      }
      el.style.transform = mq.matches || calm || p.value === 1 ? slide : `scale(${0.94 + 0.06 * p.value})`
      el.style.opacity = String(clamp01(p.value * 1.5))
      veil.style.opacity = String(clamp01(p.value))
    }
    const y: Spring = new Spring(0, () => paint(), 0.5)
    const p: Spring = new Spring(0, () => paint(), 0.002)

    // `inert` keeps focus and clicks inside the sheet; the padding stands in for the
    // scrollbar that disappears, so the page behind does not jump sideways.
    const lock = () => {
      if (locked) return
      locked = true
      const bar = window.innerWidth - document.documentElement.clientWidth
      document.body.style.overflow = 'hidden'
      if (bar > 0) document.body.style.paddingRight = `${bar}px`
      if (page) page.inert = true
      box.dataset.modal = ''
      box.style.pointerEvents = ''
      el.style.pointerEvents = ''
    }
    // Released when closing STARTS: the page answers while the sheet is still leaving.
    const unlock = () => {
      if (!locked) return
      locked = false
      document.body.style.overflow = ''
      document.body.style.paddingRight = ''
      if (page) page.inert = false
      delete box.dataset.modal
      box.style.pointerEvents = 'none'
      // a leaving sheet can still be caught; a leaving card is out of the way
      if (!mq.matches) el.style.pointerEvents = 'none'
    }

    const close = (velocity = 0) => {
      if (closing) return
      closing = true
      unlock()
      if (from?.isConnected) from.focus({ preventScroll: true })
      const onRest = () => done.current()
      if (mq.matches && !calm) y.to(height() + 40, { response: 0.32, velocity, onRest })
      else p.to(0, { response: 0.22, onRest })
    }
    closeRef.current = () => close()

    reopenRef.current = () => {
      if (!closing) return
      closing = false
      lock()
      if (mq.matches && !calm) y.to(0, { response: 0.38 })
      else p.to(1, { response: 0.32 })
      el.focus({ preventScroll: true })
    }

    // ---- opening
    lock()
    if (from?.isConnected) {
      const a = from.getBoundingClientRect()
      const b = el.getBoundingClientRect()
      el.style.transformOrigin = `${a.left + a.width / 2 - b.left}px ${a.top + a.height / 2 - b.top}px`
    }
    if (mq.matches && !calm) {
      p.value = 1
      y.set(height())
      y.to(0, { response: 0.38 })
    } else {
      p.set(0)
      p.to(1, { response: calm ? 0.2 : 0.32 })
    }
    el.focus({ preventScroll: true })

    // ---- dragging
    let base = 0
    let start = 0
    let trail: { t: number; y: number }[] = []
    const grab = (at: number) => {
      y.stop()
      p.stop()
      if (closing) {
        closing = false
        p.value = 1
        lock()
      }
      base = y.value
      start = at
      trail = [{ t: performance.now(), y: at }]
    }
    const move = (at: number) => {
      const raw = base + at - start
      y.set(raw < 0 ? -rubberband(-raw, height()) : raw)
      trail.push({ t: performance.now(), y: at })
      if (trail.length > 12) trail.shift()
    }
    const drop = () => {
      const now = performance.now()
      const recent = trail.filter((s) => now - s.t < 90)
      const a = recent[0]
      const b = recent[recent.length - 1]
      const v = a && b && b.t > a.t ? ((b.y - a.y) / (b.t - a.t)) * 1000 : 0
      // judge by where the flick is heading, not by where the finger let go
      if (y.value + project(v) > height() * 0.5) close(Math.max(0, v))
      else if (calm) y.set(0)
      else y.to(0, { response: 0.35, damping: Math.abs(v) > 80 ? 0.8 : 1, velocity: v })
    }

    // the header: any pointer, held by capture even when it leaves the element
    let held: number | null = null
    const onDown = (e: PointerEvent) => {
      if (!mq.matches || held !== null || e.button !== 0 || (e.target as HTMLElement).closest('button,a')) return
      held = e.pointerId
      handle.setPointerCapture(e.pointerId)
      grab(e.clientY)
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerId === held) move(e.clientY)
    }
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== held) return
      held = null
      drop()
    }
    handle.addEventListener('pointerdown', onDown)
    handle.addEventListener('pointermove', onMove)
    handle.addEventListener('pointerup', onUp)
    handle.addEventListener('pointercancel', onUp)

    // the content: scrolls as usual, and pulls the sheet once it is at its very top
    let mode: 'idle' | 'maybe' | 'pull' | 'scroll' = 'idle'
    let x0 = 0
    let y0 = 0
    const onTouchStart = (e: TouchEvent) => {
      if (mode === 'pull') return
      mode = mq.matches && e.touches.length === 1 ? 'maybe' : 'scroll'
      x0 = e.touches[0].clientX
      y0 = e.touches[0].clientY
    }
    const onTouchMove = (e: TouchEvent) => {
      if (mode === 'scroll' || mode === 'idle') return
      const t = e.touches[0]
      const dx = t.clientX - x0
      const dy = t.clientY - y0
      if (mode === 'maybe') {
        if (body.scrollTop > 0 || dy < 0 || Math.abs(dx) > Math.max(8, dy)) {
          if (Math.abs(dx) > 4 || Math.abs(dy) > 4) mode = 'scroll'
          return
        }
        if (e.cancelable) e.preventDefault() // hold the native scroll until the intent is clear
        if (dy < 8) return
        mode = 'pull'
        grab(t.clientY)
        return
      }
      if (e.cancelable) e.preventDefault()
      move(t.clientY)
    }
    const onTouchEnd = (e: TouchEvent) => {
      if (mode === 'pull') {
        if (e.touches.length) return
        drop()
      }
      mode = 'idle'
    }
    body.addEventListener('touchstart', onTouchStart, { passive: true })
    body.addEventListener('touchmove', onTouchMove, { passive: false })
    body.addEventListener('touchend', onTouchEnd)
    body.addEventListener('touchcancel', onTouchEnd)

    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', onKey)

    // the window crossed the phone width while open: settle in the other form
    const onForm = () => {
      if (closing) return done.current()
      p.value = 1
      y.set(0)
    }
    mq.addEventListener('change', onForm)

    return () => {
      y.stop()
      p.stop()
      unlock()
      window.removeEventListener('keydown', onKey)
      mq.removeEventListener('change', onForm)
      handle.removeEventListener('pointerdown', onDown)
      handle.removeEventListener('pointermove', onMove)
      handle.removeEventListener('pointerup', onUp)
      handle.removeEventListener('pointercancel', onUp)
      body.removeEventListener('touchstart', onTouchStart)
      body.removeEventListener('touchmove', onTouchMove)
      body.removeEventListener('touchend', onTouchEnd)
      body.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [from])

  useLayoutEffect(() => reopenRef.current(), [request])

  const close = () => closeRef.current()

  return createPortal(
    <div ref={wrap} className="fixed inset-0 z-50 overflow-hidden">
      <div ref={scrim} onClick={close} className="absolute inset-0 bg-[rgba(12,12,16,.42)] opacity-0 sm:backdrop-blur-[2px]" />
      <div className="pointer-events-none absolute inset-0 flex items-end justify-center sm:items-center sm:p-6">
        <div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          tabIndex={-1}
          className="sheet pointer-events-auto relative w-full max-w-[980px] outline-none"
        >
          {/* The rounded shell clips, the inner layer scrolls with its bar hidden: a
              scrollbar on the shell itself sat outside the rounded corner as a stray strip. */}
          <div
            className="flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[20px] border border-hair bg-card
                       shadow-[0_24px_64px_rgba(24,24,27,.22),0_2px_6px_rgba(24,24,27,.06)] sm:max-h-[94dvh] sm:rounded-[18px]"
          >
            <div ref={grip} className="shrink-0 cursor-grab touch-none select-none px-5 pb-3 pt-2 active:cursor-grabbing sm:hidden">
              <span aria-hidden className="mx-auto mb-2.5 block h-[5px] w-9 rounded-full bg-[var(--scroll)]" />
              {head(close)}
            </div>
            <div ref={scroller} className="no-scrollbar min-h-0 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)] sm:pb-0">
              {children(close)}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
