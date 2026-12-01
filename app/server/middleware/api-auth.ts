import { verifySession } from '~/server/utils/session'

/**
 * Default-deny auth for every /api route. Runs before all handlers.
 * Paths are normalized before matching so `//api/...`-style requests
 * cannot slip past the prefix check — a weird path 401s, never bypasses.
 */

const PUBLIC = new Set([
  '/api/auth/login', // needed before a session exists
  '/api/auth/logout', // only clears the cookie
])

const SELF_GUARDED = new Set([
  '/api/notifications/due-now', // scheduler — x-notify-secret
  '/api/sms-ingest', // phone forwarder — x-notify-secret
])

export default defineEventHandler((event) => {
  const path = new URL(event.path, 'http://x').pathname.replace(/\/{2,}/g, '/')
  if (!path.startsWith('/api/')) return // pages and assets
  if (PUBLIC.has(path) || SELF_GUARDED.has(path)) return

  const config = useRuntimeConfig()
  if (!verifySession(config.appPassword, getCookie(event, 'timebox_session'))) {
    throw createError({ statusCode: 401, message: 'unauthorized' })
  }
})
