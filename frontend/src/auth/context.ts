/**
 * The auth React context and its `useAuth` accessor. Kept in a
 * component-free module so the fast-refresh lint rule stays happy (files
 * mixing components and other exports are rejected).
 */

import { createContext, useContext } from 'react'
import type { User } from '../api/client'

export interface RegisterFields {
  email: string
  password: string
  full_name?: string
}

export interface AuthContextValue {
  /** The signed-in user, or null. */
  user: User | null
  /** False until the stored token has been revalidated. */
  ready: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (fields: RegisterFields) => Promise<void>
  signOut: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (context === null) {
    throw new Error('useAuth must be used inside an <AuthProvider>')
  }
  return context
}
