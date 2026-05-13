export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path === '/login') return

  const { check } = useAuth()
  const isAuth = await check()

  if (!isAuth) {
    return navigateTo('/login')
  }
})
