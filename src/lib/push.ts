import { supabase } from './supabase.ts'

// Web Push (PLAN.md 7.7). On iPhone/iPad push only works when Fammis has been
// added to the home screen, and permission must be asked from a tap.

const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY

export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!vapidPublicKey
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null
  const registration = await navigator.serviceWorker.ready
  return registration.pushManager.getSubscription()
}

export class PushPermissionError extends Error {}

/** Must be called directly from a tap (iOS requirement). */
export async function enablePush(memberId: string): Promise<void> {
  // Ask first, before anything else is awaited, so iOS sees it as part of the tap.
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new PushPermissionError(permission)

  const registration = await navigator.serviceWorker.ready
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(vapidPublicKey!),
    }))

  const json = subscription.toJSON()
  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      member_id: memberId,
      endpoint: subscription.endpoint,
      p256dh: json.keys?.p256dh,
      auth: json.keys?.auth,
      user_agent: navigator.userAgent.slice(0, 500),
    },
    { onConflict: 'endpoint' },
  )
  if (error) throw error
}

export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription()
  if (!subscription) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
  await subscription.unsubscribe()
}

/** Number on the app icon (installed app only; ignored where unsupported). */
export function setBadge(count: number): void {
  if (!('setAppBadge' in navigator)) return
  const result = count > 0 ? navigator.setAppBadge(count) : navigator.clearAppBadge()
  result.catch(() => undefined)
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(binary.length))
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}
