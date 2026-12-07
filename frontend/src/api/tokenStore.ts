/**
 * Where the JWT lives between page loads. localStorage keeps the session
 * across reloads; every access is guarded because storage can be denied
 * (private mode, blocked cookies) — losing it only means a fresh login.
 */

const TOKEN_KEY = 'arcflow.token'

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_KEY, token)
  } catch {
    // Storage unavailable: the token simply does not survive this page.
  }
}

export function clearToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Nothing to clean up if storage is unavailable.
  }
}
