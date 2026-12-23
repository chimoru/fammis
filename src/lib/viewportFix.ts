// Works around an iPhone (WebKit) bug: after the keyboard has closed, the visible area can
// stay out of step with the page, and everything pinned to the bottom of the screen (the
// tab bar) sits too high until the app is restarted. Scrolling the page by one pixel and
// back makes WebKit measure again. See https://bugs.webkit.org/show_bug.cgi?id=300523

const SETTLE_MS = 250 // wait until the keyboard or scrolling has come to rest
const COOLDOWN_MS = 2000 // never nudge over and over if it does not help

function isOutOfStep(viewport: VisualViewport): boolean {
  if (Math.abs(viewport.scale - 1) > 0.01) return false // zoomed in: a difference is normal
  // While a field has focus the keyboard may be open: a difference is normal then too.
  if (document.activeElement?.matches('input, textarea, select')) return false
  return viewport.offsetTop > 1 || window.innerHeight - viewport.height > 1
}

function nudge() {
  // A page that fits on the screen cannot scroll, so make it slightly too tall meanwhile.
  const { style } = document.body
  const minHeight = style.minHeight
  style.minHeight = 'calc(100dvh + 2px)'
  const step = window.scrollY > 0 ? -1 : 1
  window.scrollBy({ top: step, behavior: 'instant' })
  requestAnimationFrame(() => {
    window.scrollBy({ top: -step, behavior: 'instant' })
    style.minHeight = minHeight
  })
}

/** Call once at startup. Does nothing as long as the visible area is correct. */
export function startViewportFix() {
  const viewport = window.visualViewport
  if (!viewport) return
  let timer: number | undefined
  let lastNudge = -COOLDOWN_MS

  function check() {
    if (!isOutOfStep(viewport!) || performance.now() - lastNudge < COOLDOWN_MS) return
    lastNudge = performance.now()
    nudge()
  }
  function schedule() {
    window.clearTimeout(timer)
    timer = window.setTimeout(check, SETTLE_MS)
  }

  viewport.addEventListener('resize', schedule)
  viewport.addEventListener('scroll', schedule)
  window.addEventListener('scroll', schedule, { passive: true })
  document.addEventListener('focusout', schedule)
  document.addEventListener('visibilitychange', schedule)
}
