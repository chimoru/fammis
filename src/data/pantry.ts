import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase.ts'
import type { PantryStaple } from './types.ts'

const key = ['pantry-staples'] as const

/** Suggested staples shown until they are added. */
export const SUGGESTED_STAPLES = ['salt', 'peppar', 'vatten', 'olja', 'socker']

export function usePantryStaples() {
  return useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.from('pantry_staples').select('*').order('name')
      if (error) throw error
      return data as PantryStaple[]
    },
  })
}

export function useAddPantryStaple() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { householdId: string; name: string }) => {
      const { error } = await supabase
        .from('pantry_staples')
        .insert({ household_id: input.householdId, name: input.name.trim().toLowerCase() })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  })
}

export function useDeletePantryStaple() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('pantry_staples').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key }),
  })
}
