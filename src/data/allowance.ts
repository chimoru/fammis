import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase.ts'
import type { AllowanceSettings, AllowanceWeek } from './types.ts'

const keys = {
  settings: ['allowance-settings'] as const,
  weeks: ['allowance-weeks'] as const,
}

/** Allowance settings per child: Map member_id → settings. */
export function useAllowanceSettings() {
  return useQuery({
    queryKey: keys.settings,
    queryFn: async () => {
      const { data, error } = await supabase.from('allowance_settings').select('*')
      if (error) throw error
      return new Map((data as AllowanceSettings[]).map((s) => [s.member_id, s]))
    },
  })
}

export function useSaveAllowance() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      memberId: string
      weeklyAmount: number
      pointsGoal: number
      active: boolean
      updatedBy: string
    }) => {
      const { error } = await supabase.from('allowance_settings').upsert(
        {
          member_id: input.memberId,
          weekly_amount: input.weeklyAmount,
          points_goal: input.pointsGoal,
          active: input.active,
          updated_by: input.updatedBy,
        },
        { onConflict: 'member_id' },
      )
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.settings }),
  })
}

/** Closed weeks (locked results), newest first. */
export function useAllowanceWeeks() {
  return useQuery({
    queryKey: keys.weeks,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('allowance_weeks')
        .select('*')
        .order('week_start', { ascending: false })
      if (error) throw error
      return data as AllowanceWeek[]
    },
  })
}

export function useCloseWeek() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { memberId: string; weekStart: string }) => {
      const { error } = await supabase.rpc('close_allowance_week', {
        p_member_id: input.memberId,
        p_week_start: input.weekStart,
      })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.weeks }),
  })
}

export function useMarkPaid() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { memberId: string; weekStart: string }) => {
      const { error } = await supabase.rpc('mark_allowance_paid', {
        p_member_id: input.memberId,
        p_week_start: input.weekStart,
      })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.weeks }),
  })
}

export function formatKr(amount: number): string {
  return `${amount.toLocaleString('sv-SE', { maximumFractionDigits: 2 })} kr`
}
