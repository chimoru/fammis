import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { setBadge } from '../lib/push.ts'
import { supabase } from '../lib/supabase.ts'
import { AuthContext, type AuthState } from './authContext.ts'
import { mustSetPassword as storedMustSetPassword, setMustSetPassword } from './authRedirect.ts'
import { readAdultLogin, readKidDevice, writeAdultLogin, writeKidDevice, type KidDevice } from './kidDevice.ts'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [mustSetPassword, setMustSetPasswordState] = useState(storedMustSetPassword)
  const [kidDevice, setKidDeviceState] = useState<KidDevice | null>(readKidDevice)
  const [adultLogin, setAdultLoginState] = useState(readAdultLogin)

  useEffect(() => {
    // getSession() waits until tokens in the URL (from email links) are processed.
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })

    // Only update state here: calling other Supabase methods inside this
    // callback can deadlock the auth client.
    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession)
      if (event === 'PASSWORD_RECOVERY') {
        setMustSetPassword(true)
        setMustSetPasswordState(true)
      }
      if (event === 'SIGNED_OUT') {
        setMustSetPassword(false)
        setMustSetPasswordState(false)
        // On a kids' device, signing out returns to the kids' screen.
        writeAdultLogin(false)
        setAdultLoginState(false)
        setBadge(0)
        queryClient.clear()
      }
    })
    return () => data.subscription.unsubscribe()
  }, [queryClient])

  const value = useMemo<AuthState>(
    () => ({
      session,
      loading,
      mustSetPassword,
      passwordSet: () => {
        setMustSetPassword(false)
        setMustSetPasswordState(false)
      },
      kidDevice,
      setKidDevice: (device) => {
        writeKidDevice(device)
        setKidDeviceState(device)
      },
      adultLogin,
      setAdultLogin: (value) => {
        writeAdultLogin(value)
        setAdultLoginState(value)
      },
    }),
    [session, loading, mustSetPassword, kidDevice, adultLogin],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
