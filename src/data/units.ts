// Units and amounts for recipe ingredients.

export const UNITS = ['st', 'g', 'kg', 'ml', 'dl', 'l', 'tsk', 'msk', 'krm', 'nypa', 'förp', 'burk', 'klyfta'] as const

export function isKnownUnit(unit: string | null): boolean {
  if (!unit) return true
  return (UNITS as readonly string[]).includes(unit.trim().toLowerCase())
}

/** Parses "1,5", "1.5" or "1/2" to a number. Empty input gives null; invalid gives NaN. */
export function parseAmount(text: string): number | null {
  const value = text.trim().replace(',', '.')
  if (!value) return null
  const fraction = value.match(/^(\d+)\s*\/\s*(\d+)$/)
  if (fraction) return Number(fraction[1]) / Number(fraction[2])
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : Number.NaN
}

/** Formats an amount the Swedish way, e.g. 1.5 → "1,5". */
export function formatAmount(amount: number | null): string {
  if (amount === null) return ''
  return amount.toLocaleString('sv-SE', { maximumFractionDigits: 2 })
}

/** Lower-case, trimmed, unique tags. */
export function normalizeTags(tags: string[]): string[] {
  return [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))]
}
