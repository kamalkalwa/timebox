export function useAuth() {
  const authenticated = useState('authenticated', () => false)
  const checking = useState('auth_checking', () => true)

  async function check() {
    checking.value = true
    try {
      await $fetch('/api/auth/check')
      authenticated.value = true
    } catch {
      authenticated.value = false
    } finally {
      checking.value = false
    }
    return authenticated.value
  }

  async function login(password: string) {
    await $fetch('/api/auth/login', {
      method: 'POST',
      body: { password },
    })
    authenticated.value = true
  }

  async function logout() {
    await $fetch('/api/auth/logout', { method: 'POST' })
    authenticated.value = false
  }

  return { authenticated, checking, check, login, logout }
}
