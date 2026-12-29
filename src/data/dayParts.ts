import type { DayPart } from './types.ts'

/** The sections of a child's day, in the order they are shown. */
export const DAY_PARTS: { key: DayPart; label: string }[] = [
  { key: 'morning', label: 'Morgon' },
  { key: 'day', label: 'Under dagen' },
  { key: 'after_school', label: 'Efter skolan' },
  { key: 'evening', label: 'Kväll' },
]

/** Splits items into the sections of the day. Sections without items are left out. */
export function byDayPart<T>(items: T[], dayPartOf: (item: T) => DayPart) {
  return DAY_PARTS.map((part) => ({ ...part, items: items.filter((item) => dayPartOf(item) === part.key) })).filter(
    (part) => part.items.length > 0,
  )
}
