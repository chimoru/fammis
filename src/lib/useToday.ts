import { useEffect, useState } from 'react'
import { fromDateKey, toDateKey } from './week.ts'

const CHECK_MS = 15_000

/**
 * Today's date key by the device's clock. Changes by itself at midnight, and at once
 * when the app is shown again (iOS stops timers while the app is in the background).
 */
export function useTodayKey(): string {
  const [todayKey, setTodayKey] = useState(() => toDateKey(new Date()))
  useEffect(() => {
    // Checking the clock often, instead of one timer until midnight, also handles sleep
    // and a changed clock or time zone. An unchanged key does not re-render the page.
    const check = () => setTodayKey(toDateKey(new Date()))
    const timer = window.setInterval(check, CHECK_MS)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('pageshow', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('pageshow', check)
    }
  }, [])
  return todayKey
}

/** Today as a Date (midnight), see useTodayKey(). */
export function useToday(): Date {
  return fromDateKey(useTodayKey())
}
