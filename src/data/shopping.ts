import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { supabase } from '../lib/supabase.ts'
import type { ShoppingList, ShoppingListItem, ShoppingListWithItems } from './types.ts'

const keys = {
  lists: ['shopping-lists'] as const,
  list: (id: string) => ['shopping-lists', id] as const,
}

export interface ShoppingListSummary extends ShoppingList {
  shopping_list_items: Pick<ShoppingListItem, 'checked'>[]
}

/** All lists, newest first, with checked flags for a progress count. */
export function useShoppingLists() {
  return useQuery({
    queryKey: keys.lists,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('shopping_lists')
        .select('*, shopping_list_items(checked)')
        .order('created_at', { ascending: false })
      if (error) throw error
      return data as ShoppingListSummary[]
    },
  })
}

export function useShoppingList(id: string | undefined) {
  return useQuery({
    queryKey: keys.list(id ?? ''),
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('shopping_lists')
        .select('*, shopping_list_items(*)')
        .eq('id', id!)
        .order('position', { referencedTable: 'shopping_list_items' })
        .maybeSingle()
      if (error) throw error
      return data as ShoppingListWithItems | null
    },
  })
}

/**
 * Live updates: when the other parent checks or adds an item, refetch.
 * Supabase Realtime applies RLS, so only this household's changes arrive.
 */
export function useShoppingListRealtime(listId: string | undefined) {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (!listId) return
    const channel = supabase
      .channel(`shopping-list-${listId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_list_items' }, () => {
        queryClient.invalidateQueries({ queryKey: keys.lists })
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [listId, queryClient])
}

/** Check/uncheck an item. Updates the screen immediately, then saves. */
export function useToggleItem(listId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { id: string; checked: boolean }) => {
      const { error } = await supabase
        .from('shopping_list_items')
        .update({ checked: input.checked })
        .eq('id', input.id)
      if (error) throw error
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: keys.list(listId) })
      const previous = queryClient.getQueryData<ShoppingListWithItems | null>(keys.list(listId))
      if (previous) {
        queryClient.setQueryData<ShoppingListWithItems>(keys.list(listId), {
          ...previous,
          shopping_list_items: previous.shopping_list_items.map((item) =>
            item.id === input.id ? { ...item, checked: input.checked } : item,
          ),
        })
      }
      return { previous }
    },
    onError: (_error, _input, context) => {
      // Saving failed: put the item back as it was.
      if (context?.previous) queryClient.setQueryData(keys.list(listId), context.previous)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.lists }),
  })
}

export function useAddItem(listId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: { name: string; position: number }) => {
      const { error } = await supabase.from('shopping_list_items').insert({
        list_id: listId,
        name: input.name.trim(),
        source: 'manual',
        position: input.position,
      })
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.lists }),
  })
}

export function useDeleteItem() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('shopping_list_items').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.lists }),
  })
}

export function useDeleteList() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('shopping_lists').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.lists }),
  })
}
