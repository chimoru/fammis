import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/authContext.ts'
import { callFunction } from '../lib/functions.ts'
import { appUrl, supabase } from '../lib/supabase.ts'
import type { KidTheme, Member, MemberWithHousehold } from './types.ts'

const keys = {
  me: (userId: string | undefined) => ['me', userId] as const,
  members: ['members'] as const,
  invites: ['parent-invites'] as const,
}

/** The signed-in user's own member row and household (null if none yet). */
export function useMe() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: keys.me(userId),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('members')
        .select('*, household:households(*)')
        .eq('user_id', userId!)
        .maybeSingle()
      if (error) throw error
      return data as MemberWithHousehold | null
    },
    // A child's screen can stay open for days: pick up a theme change by itself.
    refetchInterval: (query) => (query.state.data?.role === 'child' ? 60_000 : false),
  })
}

/** All members of the household, in display order. */
export function useMembers() {
  return useQuery({
    queryKey: keys.members,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('members')
        .select('*')
        .order('sort_order')
        .order('created_at')
      if (error) throw error
      return data as Member[]
    },
  })
}

/** Adults who have not joined yet: member id → email (null = no account left to invite). */
export function useParentInvites() {
  return useQuery({
    queryKey: keys.invites,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_parent_invites')
      if (error) throw error
      const rows = data as { member_id: string; email: string | null }[]
      return new Map(rows.map((row) => [row.member_id, row.email]))
    },
  })
}

function useInvalidateMembers() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.members }),
      queryClient.invalidateQueries({ queryKey: keys.invites }),
      queryClient.invalidateQueries({ queryKey: ['me'] }),
    ])
}

export function useCreateHousehold() {
  const invalidate = useInvalidateMembers()
  return useMutation({
    mutationFn: async (input: { householdName: string; displayName: string }) => {
      const { error } = await supabase.rpc('create_household', {
        household_name: input.householdName,
        parent_display_name: input.displayName,
      })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

export interface MemberFields {
  display_name: string
  avatar_emoji: string | null
  avatar: string | null
  color: string | null
}

export function useAddChild() {
  const invalidate = useInvalidateMembers()
  return useMutation({
    mutationFn: async (input: MemberFields & { household_id: string; sort_order: number }) => {
      const { error } = await supabase.from('members').insert({ ...input, role: 'child' })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

export function useUpdateMember() {
  const invalidate = useInvalidateMembers()
  return useMutation({
    mutationFn: async ({ id, ...fields }: MemberFields & { id: string }) => {
      const { error } = await supabase.from('members').update(fields).eq('id', id)
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

export function useDeleteMember() {
  const invalidate = useInvalidateMembers()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('members').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** Invites an adult, or sends a new invite to one who has not joined yet (memberId). */
export function useInviteParent() {
  const invalidate = useInvalidateMembers()
  return useMutation({
    mutationFn: (input: { email: string; displayName: string; memberId?: string }) =>
      callFunction('invite-parent', {
        email: input.email,
        display_name: input.displayName,
        redirect_to: appUrl(),
        member_id: input.memberId,
      }),
    onSuccess: invalidate,
  })
}

/** Takes back an invite: the link stops working and the person leaves the list. */
export function useRemoveInvite() {
  const invalidate = useInvalidateMembers()
  return useMutation({
    mutationFn: (memberId: string) => callFunction('invite-parent', { action: 'remove', member_id: memberId }),
    onSuccess: invalidate,
  })
}

/** Change your own picture and colour (children may do this too). */
export function useSetMyAvatar() {
  const invalidate = useInvalidateMembers()
  return useMutation({
    mutationFn: async (input: { avatar: string; color: string }) => {
      const { error } = await supabase.rpc('set_my_avatar', { p_avatar: input.avatar, p_color: input.color })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** Switch the seasonal theme on the kids' screens on or off (null = normal look). */
export function useSetKidTheme() {
  const invalidate = useInvalidateMembers()
  return useMutation({
    mutationFn: async ({ householdId, theme }: { householdId: string; theme: KidTheme | null }) => {
      const { error } = await supabase.from('households').update({ kid_theme: theme }).eq('id', householdId)
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}
