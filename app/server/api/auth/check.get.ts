export default defineEventHandler((event) => {
  const config = useRuntimeConfig()
  const session = getCookie(event, 'wa_session')

  if (session !== config.appPassword) {
    throw createError({ statusCode: 401, message: 'Not authenticated' })
  }

  return { authenticated: true }
})
