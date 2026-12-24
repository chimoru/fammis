import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

const HOLD_MS = 350
/** Moving further than this before the hold time is up means scrolling, not dragging. */
const MOVE_TOLERANCE = 8
/** The page scrolls while the finger is this close to the pinned header or the tab bar. */
const EDGE = 48
const TAB_BAR_HEIGHT = 80
const SCROLL_STEP = 7

export interface DragState {
  from: string
  to: string
  /** How far each row has moved from its place (px). */
  offsets: Record<string, number>
}

/** After a drop: how far from its new place each content starts before it glides there (px). */
export type Landing = Record<string, number>

interface Row {
  key: string
  top: number
  bottom: number
}

/**
 * Press and hold a row, then drag it to another place in the list. The rows it
 * passes make room by moving one step the other way. Rows are the elements with
 * `data-drag-key` inside `listRef`, and what moves in them has `data-drag-content`.
 * A quick swipe still scrolls the page and a tap still opens links.
 */
export function useDragToMove(listRef: RefObject<HTMLElement | null>, onDrop: (from: string, to: string) => void) {
  const [drag, setDrag] = useState<DragState | null>(null)
  const [landing, setLanding] = useState<Landing>({})
  const stopRef = useRef<(() => void) | null>(null)

  // Leaving the page in the middle of a drag.
  useEffect(() => () => stopRef.current?.(), [])

  function startPress(event: ReactPointerEvent, from: string) {
    const list = listRef.current
    if (!list || !event.isPrimary || event.button !== 0) return
    stopRef.current?.()

    const { pointerId, clientX: startX, clientY: startY } = event
    const startScroll = window.scrollY
    let y = startY
    let rows: Row[] = []
    let to = from
    let lifted = false
    let frame = 0

    const center = (row: Row) => (row.top + row.bottom) / 2

    function update() {
      const pageY = y + window.scrollY
      const start = rows.findIndex((r) => r.key === from)
      if (start < 0) return
      const own = rows[start]
      const below = rows.findIndex((r) => pageY < r.bottom)
      const end = below < 0 ? rows.length - 1 : below
      to = rows[end].key
      const offsets: Record<string, number> = {}
      rows.forEach((row, i) => {
        const next = moveIndex(i, start, end)
        if (next !== i) offsets[row.key] = center(rows[next]) - center(row)
      })
      // Never past the ends of the list, where the header or tab bar would hide it.
      offsets[from] = Math.min(rows[rows.length - 1].bottom - own.bottom, Math.max(rows[0].top - own.top, pageY - startY - startScroll))
      setDrag({ from, to, offsets })
    }

    /** Where everything is on the screen right now, seen from the place it will get. */
    function measureLanding(): Landing {
      const start = rows.findIndex((r) => r.key === from)
      const end = rows.findIndex((r) => r.key === to)
      const result: Landing = {}
      rows.forEach((row, i) => {
        const content = list!.querySelector(`[data-drag-key="${row.key}"] [data-drag-content]`)
        if (!content) return
        const rect = content.getBoundingClientRect()
        const place = rows[moveIndex(i, start, end)]
        const distance = (rect.top + rect.bottom) / 2 + window.scrollY - center(place)
        if (Math.abs(distance) >= 1) result[place.key] = distance
      })
      return result
    }

    function autoScroll() {
      const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
      const before = window.scrollY
      // Only towards the edge the finger is moving to, so that lifting the last row
      // does not scroll by itself.
      if (y < header + EDGE && y < startY - MOVE_TOLERANCE) window.scrollBy(0, -SCROLL_STEP)
      else if (y > window.innerHeight - TAB_BAR_HEIGHT - EDGE && y > startY + MOVE_TOLERANCE) window.scrollBy(0, SCROLL_STEP)
      if (window.scrollY !== before) update()
      frame = requestAnimationFrame(autoScroll)
    }

    function lift() {
      lifted = true
      setLanding({})
      rows = [...list!.querySelectorAll<HTMLElement>('[data-drag-key]')].map((el) => {
        const rect = el.getBoundingClientRect()
        return { key: el.dataset.dragKey!, top: rect.top + window.scrollY, bottom: rect.bottom + window.scrollY }
      })
      update()
      frame = requestAnimationFrame(autoScroll)
    }

    function onMove(e: PointerEvent) {
      if (e.pointerId !== pointerId) return
      y = e.clientY
      if (lifted) update()
      else if (Math.hypot(e.clientX - startX, e.clientY - startY) > MOVE_TOLERANCE) stop()
    }

    function onUp(e: PointerEvent) {
      if (e.pointerId !== pointerId) return
      if (!lifted) {
        stop()
      } else {
        // The click that follows must not open the recipe.
        window.addEventListener('click', blockClick, true)
        setTimeout(() => window.removeEventListener('click', blockClick, true), 50)
        removeListeners()
        const next = measureLanding()
        if (to !== from) onDrop(from, to)
        // Let the moved rows reach the query cache first, or the old order would
        // flash by for a moment.
        setTimeout(() => {
          setLanding(next)
          setDrag(null)
        })
      }
    }

    function onCancel(e: PointerEvent) {
      if (e.pointerId === pointerId) stop()
    }

    // Must be non-passive and in place before the drag starts: it is the only way to
    // keep iPhones from scrolling the page under a held row.
    function onTouchMove(e: TouchEvent) {
      if (lifted && e.cancelable) e.preventDefault()
    }

    function removeListeners() {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('contextmenu', prevent)
      window.removeEventListener('dragstart', prevent)
      stopRef.current = null
    }

    function stop() {
      removeListeners()
      setDrag(null)
    }

    const timer = setTimeout(lift, HOLD_MS)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    // The browser's own long-press menu and link/picture dragging.
    window.addEventListener('contextmenu', prevent)
    window.addEventListener('dragstart', prevent)
    stopRef.current = stop
  }

  return { drag, landing, startPress }
}

/** The new index of item `i` when the item at `from` is moved to `to`. */
function moveIndex(i: number, from: number, to: number): number {
  if (i === from) return to
  if (from < i && i <= to) return i - 1
  if (to <= i && i < from) return i + 1
  return i
}

function prevent(event: Event) {
  event.preventDefault()
}

function blockClick(event: Event) {
  event.preventDefault()
  event.stopPropagation()
}
