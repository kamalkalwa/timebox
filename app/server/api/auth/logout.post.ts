export default defineEventHandler((event) => {
  deleteCookie(event, 'timebox_session', { path: '/' })
  return { ok: true }
})
