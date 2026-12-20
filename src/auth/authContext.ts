import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'

export interface AuthState {
  session: Session | null
  /** True until the stored session (or tokens in the URL) have been read. */
  loading: boolean
  /** True after following an invite or password-reset link. */
  mustSetPassword: boolean
  passwordSet: () => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
