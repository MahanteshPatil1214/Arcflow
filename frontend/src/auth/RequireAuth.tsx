import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from './context'

/**
 * Route wrapper: waits for the stored token to be revalidated, then either
 * renders the page or bounces the visitor to the sign-in form.
 */
export default function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth()

  if (!ready) return <p className="route-loading">Loading…</p>
  if (user === null) return <Navigate to="/login" replace />
  return <>{children}</>
}
