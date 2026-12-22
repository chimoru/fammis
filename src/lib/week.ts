import { addDays, format, getISOWeek, parse, startOfISOWeek } from 'date-fns'
import { sv } from 'date-fns/locale'

// Week helpers. Weeks start on Monday and use ISO week numbers (PLAN.md).
// Dates are handled in the device's local time zone (the family is in Sweden).

/** "2026-12-21" for a local date. */
export function toDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

export function fromDateKey(key: string): Date {
  return parse(key, 'yyyy-MM-dd', new Date())
}

export function mondayOf(date: Date): Date {
  return startOfISOWeek(date)
}

export function weekDays(monday: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

export function weekNumber(date: Date): number {
  return getISOWeek(date)
}

/** "21–27 dec" or "29 dec – 4 jan". */
export function weekRangeLabel(monday: Date): string {
  const sunday = addDays(monday, 6)
  return monday.getMonth() === sunday.getMonth()
    ? `${format(monday, 'd')}–${format(sunday, 'd MMM', { locale: sv })}`
    : `${format(monday, 'd MMM', { locale: sv })} – ${format(sunday, 'd MMM', { locale: sv })}`
}

/** "mån", "tis", "ons", "tors", "fre", "lör", "sön" */
export function weekdayShort(date: Date): string {
  return format(date, 'EEE', { locale: sv })
}

/** "måndag 21 dec" */
export function dayLabel(date: Date): string {
  return format(date, 'EEEE d MMM', { locale: sv })
}

/** "24 dec" for a date key. */
export function shortDateLabel(key: string): string {
  return format(fromDateKey(key), 'd MMM', { locale: sv })
}
