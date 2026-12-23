import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'
import type { KidDevice } from './kidDevice.ts'

export interface AuthState {
  session: Session | null
  /** True until the stored session (or tokens in the URL) have been read. */
  loading: boolean
  /** True after following an invite or password-reset link. */
  mustSetPassword: boolean
  passwordSet: () => void
  /** Set when this device is a kids' device (token in localStorage). */
  kidDevice: KidDevice | null
  setKidDevice: (device: KidDevice | null) => void
  /** An adult passed the question in AdultGate on a kids' device. */
  adultLogin: boolean
  setAdultLogin: (value: boolean) => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
