import { FunctionsHttpError } from '@supabase/supabase-js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/authContext.ts'
import { appUrl, supabase } from '../lib/supabase.ts'
import type { Member, MemberWithHousehold } from './types.ts'

const keys = {
  me: (userId: string | undefined) => ['me', userId] as const,
  members: ['members'] as const,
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

function useInvalidateMembers() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.members }),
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

/** Error codes returned by the invite-parent Edge Function. */
export class InviteError extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

export function useInviteParent() {
  const invalidate = useInvalidateMembers()
  return useMutation({
    mutationFn: async (input: { email: string; displayName: string }) => {
      const { error } = await supabase.functions.invoke('invite-parent', {
        body: {
          email: input.email,
          display_name: input.displayName,
          redirect_to: appUrl(),
        },
      })
      if (error) {
        let code = 'unknown'
        if (error instanceof FunctionsHttpError) {
          const body = await error.context.json().catch(() => null)
          code = body?.error ?? code
        }
        throw new InviteError(code)
      }
    },
    onSuccess: invalidate,
  })
}
