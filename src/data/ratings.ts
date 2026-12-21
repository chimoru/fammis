import type { Member, RecipeRating } from './types.ts'

type Rating = Pick<RecipeRating, 'member_id' | 'rating'>

/** Average rating from the adults, or null if no adult has rated. */
export function adultAverage(ratings: Rating[], members: Member[]): number | null {
  const adultIds = new Set(members.filter((m) => m.role === 'parent').map((m) => m.id))
  const values = ratings.filter((r) => adultIds.has(r.member_id)).map((r) => r.rating)
  if (values.length === 0) return null
  return values.reduce((a, b) => a + b, 0) / values.length
}

export function ratingFor(ratings: Rating[], memberId: string): number | null {
  return ratings.find((r) => r.member_id === memberId)?.rating ?? null
}

export function formatRating(value: number): string {
  return value.toLocaleString('sv-SE', { maximumFractionDigits: 1 })
}
