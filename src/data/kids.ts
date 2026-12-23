import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { KidDeviceMode } from '../auth/kidDevice.ts'
import { callFunction } from '../lib/functions.ts'
import { supabase } from '../lib/supabase.ts'
import type { KidTheme } from './types.ts'

export interface KidLoginStatus {
  member_id: string
  has_login: boolean
  has_pin: boolean
  locked_until: string | null
}

export interface KidDeviceRow {
  id: string
  name: string
  /** Set for a single child's device; null for a shared device. */
  member_id: string | null
  created_at: string
  last_used_at: string | null
}

export interface KidProfile {
  id: string
  display_name: string
  avatar_emoji: string | null
  avatar: string | null
  color: string | null
  locked_until: string | null
}

const keys = {
  logins: ['kid-logins'] as const,
  devices: ['kid-devices'] as const,
}

/** Login status (account, PIN, lock) of the household's children. */
export function useKidLogins() {
  return useQuery({
    queryKey: keys.logins,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_kid_logins')
      if (error) throw error
      return new Map((data as KidLoginStatus[]).map((row) => [row.member_id, row]))
    },
  })
}

function useInvalidateKidData() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: keys.logins }),
      queryClient.invalidateQueries({ queryKey: keys.devices }),
      queryClient.invalidateQueries({ queryKey: ['members'] }),
    ])
}

export function useSetKidPin() {
  const invalidate = useInvalidateKidData()
  return useMutation({
    mutationFn: (input: { memberId: string; pin: string }) =>
      callFunction('kid-account', { action: 'set_pin', member_id: input.memberId, pin: input.pin }),
    onSuccess: invalidate,
  })
}

export function useRemoveKidLogin() {
  const invalidate = useInvalidateKidData()
  return useMutation({
    mutationFn: (memberId: string) => callFunction('kid-account', { action: 'remove', member_id: memberId }),
    onSuccess: invalidate,
  })
}

export function useKidDevices() {
  return useQuery({
    queryKey: keys.devices,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_kid_devices')
      if (error) throw error
      return data as KidDeviceRow[]
    },
  })
}

export function useRevokeKidDevice() {
  const invalidate = useInvalidateKidData()
  return useMutation({
    mutationFn: async (deviceId: string) => {
      const { error } = await supabase.rpc('revoke_kid_device', { p_device_id: deviceId })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

export function registerKidDevice(input: { mode: KidDeviceMode; memberId?: string; name: string }) {
  return callFunction<{ token: string; id: string; mode: KidDeviceMode }>('kid-device-register', {
    mode: input.mode,
    member_id: input.memberId,
    name: input.name,
  })
}

export function fetchKidProfiles(deviceToken: string) {
  return callFunction<{ mode: KidDeviceMode; device_name: string; theme: KidTheme | null; profiles: KidProfile[] }>(
    'kid-profiles',
    { device_token: deviceToken },
  )
}

/** Signs a child in on a kids' device (PIN only for shared devices). */
export async function kidSignIn(deviceToken: string, memberId?: string, pin?: string) {
  const { token_hash } = await callFunction<{ token_hash: string }>('kid-login', {
    device_token: deviceToken,
    member_id: memberId,
    pin,
  })
  const { error } = await supabase.auth.verifyOtp({ token_hash, type: 'magiclink' })
  if (error) throw error
}
