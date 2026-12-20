// Row types for the tables used by the app (kept by hand; small schema).

export type MemberRole = 'parent' | 'child'

export interface Household {
  id: string
  name: string
  created_at: string
}

export interface Member {
  id: string
  household_id: string
  user_id: string | null
  display_name: string
  role: MemberRole
  avatar_emoji: string | null
  color: string | null
  sort_order: number
  created_at: string
}

export interface MemberWithHousehold extends Member {
  household: Household
}
