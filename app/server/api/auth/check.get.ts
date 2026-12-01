// The api-auth middleware has already verified the session by the time
// this handler runs — reaching it at all means the caller is authenticated.
export default defineEventHandler(() => ({ authenticated: true }))
