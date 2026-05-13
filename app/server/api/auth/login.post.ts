export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const config = useRuntimeConfig()

  if (body.password !== config.appPassword) {
    throw createError({ statusCode: 401, message: 'Invalid password' })
  }

  // Set a simple session cookie
  setCookie(event, 'wa_session', config.appPassword, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24 * 30, // 30 days
    path: '/',
  })

  return { ok: true }
})
