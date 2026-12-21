/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'

declare let self: ServiceWorkerGlobalScope

// Activate a new version of the app right away.
self.skipWaiting()
clientsClaim()

// Precache the app shell (list injected at build time by vite-plugin-pwa).
// API calls to Supabase are not cached, so data is always fresh.
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

interface PushPayload {
  title?: string
  body?: string
  /** Number of tasks waiting for review, shown on the app icon. */
  badge?: number
  url?: string
  tag?: string
}

// Push from notify-parents: show the notification and update the app badge.
self.addEventListener('push', (event) => {
  let data: PushPayload = {}
  try {
    data = event.data?.json() ?? {}
  } catch {
    data = { body: event.data?.text() }
  }

  const work: Promise<unknown>[] = [
    self.registration.showNotification(data.title ?? 'Fammis', {
      body: data.body,
      icon: 'icons/icon-192.png',
      tag: data.tag,
      data: { url: data.url ?? './' },
    }),
  ]
  if (typeof data.badge === 'number' && 'setAppBadge' in self.navigator) {
    work.push(data.badge > 0 ? self.navigator.setAppBadge(data.badge) : self.navigator.clearAppBadge())
  }
  event.waitUntil(Promise.all(work))
})

// Tapping the notification opens (or focuses) the app on the review list.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url ?? './', self.registration.scope).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        await client.navigate(url).catch(() => undefined)
        return client.focus()
      }
      return self.clients.openWindow(url)
    })(),
  )
})
