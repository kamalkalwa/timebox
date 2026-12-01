import { mintSession } from '~/server/utils/session'

// 5 attempts per IP per minute — enough for a human, useless for brute force
const attempts = new Map<string, number[]>()

export default defineEventHandler(async (event) => {
  const ip = getRequestIP(event, { xForwardedFor: true }) || 'unknown'
  const now = Date.now()
  const recent = (attempts.get(ip) || []).filter((t) => now - t < 60_000)
  if (recent.length >= 5) {
    throw createError({ statusCode: 429, message: 'Too many attempts — wait a minute' })
  }
  attempts.set(ip, [...recent, now])

  const body = await readBody(event)
  const config = useRuntimeConfig()
  if (!config.appPassword || body.password !== config.appPassword) {
    throw createError({ statusCode: 401, message: 'Invalid password' })
  }

  setCookie(event, 'timebox_session', mintSession(config.appPassword), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30,
    path: '/',
  })

  return { ok: true }
})
