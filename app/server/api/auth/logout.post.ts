export default defineEventHandler((event) => {
  deleteCookie(event, 'wa_session', { path: '/' })
  return { ok: true }
})
