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

// Push notification handling is added in phase 6.
