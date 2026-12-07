/**
 * Session state for the whole app: who is signed in, and how to sign
 * in/out. The JWT is persisted by `tokenStore`; on first render the
 * provider revalidates it against `GET /auth/me`.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { fetchMe, login as loginRequest, register as registerRequest } from '../api/client'
import { clearToken, getToken, setToken } from '../api/tokenStore'
import { AuthContext, type AuthContextValue, type RegisterFields } from './context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthContextValue['user']>(null)
  // No stored token means there is nothing to revalidate — start ready.
  const [ready, setReady] = useState(() => getToken() === null)

  useEffect(() => {
    const token = getToken()
    if (!token) return

    let cancelled = false
    fetchMe(token)
      .then((me) => {
        if (!cancelled) setUser(me)
      })
      .catch(() => {
        // Expired or revoked token: drop it and start signed out.
        clearToken()
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const { access_token } = await loginRequest(email, password)
    setToken(access_token)
    setUser(await fetchMe(access_token))
  }, [])

  const signUp = useCallback(
    async (fields: RegisterFields) => {
      await registerRequest(fields)
      // Registration does not return a token — log straight in so the
      // user lands in the app without a second trip through the form.
      await signIn(fields.email, fields.password)
    },
    [signIn],
  )

  const signOut = useCallback(() => {
    clearToken()
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({ user, ready, signIn, signUp, signOut }),
    [user, ready, signIn, signUp, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
