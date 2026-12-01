import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Stateless sessions: the cookie is `<ts36>.<hmac(appPassword, ts36)>`.
 * The password never leaves the server, nothing is stored, and rotating
 * APP_PASSWORD invalidates every outstanding session at once.
 */

const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000

const sign = (key: string, ts: string) => createHmac('sha256', key).update(ts).digest('hex')

export function mintSession(key: string): string {
  const ts = Date.now().toString(36)
  return `${ts}.${sign(key, ts)}`
}

export function verifySession(key: string | undefined, token: string | undefined): boolean {
  if (!key || !token) return false
  const [ts, mac] = token.split('.')
  if (!ts || !mac) return false
  const expected = sign(key, ts)
  if (mac.length !== expected.length) return false
  if (!timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return false
  return Date.now() - parseInt(ts, 36) < MAX_AGE_MS
}
