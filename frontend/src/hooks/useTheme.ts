/**
 * Theme management (Phase 8.2).
 *
 * Tracks the UI theme (light / dark / system) in `localStorage` and
 * applies it as a `data-theme` attribute on the document element so the
 * CSS variables in `index.css` pick the right palette.
 *
 * "system" follows the operating system's color-scheme preference and
 * re-evaluates whenever that preference changes.
 */

import { useCallback, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'arcflow.theme'

/** Resolve the effective theme for "system" based on the OS preference. */
function resolveSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** The theme attribute to apply: "light" or "dark" (never "system"). */
function effectiveTheme(theme: Theme): 'light' | 'dark' {
  return theme === 'system' ? resolveSystemTheme() : theme
}

/** Read the stored theme, defaulting to system. */
function storedTheme(): Theme {
  if (typeof localStorage === 'undefined') return 'system'
  const raw = localStorage.getItem(STORAGE_KEY)
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  return 'system'
}

export function useTheme(): {
  theme: Theme
  /** Cycle through light → dark → system → light. */
  toggleTheme: () => void
  setTheme: (theme: Theme) => void
  /** The resolved "light" or "dark" value. */
  resolved: 'light' | 'dark'
} {
  const [theme, setThemeState] = useState<Theme>(storedTheme)

  useEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-theme', effectiveTheme(theme))
  }, [theme])

  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const next: Theme = current === 'light' ? 'dark' : current === 'dark' ? 'system' : 'light'
      localStorage.setItem(STORAGE_KEY, next)
      return next
    })
  }, [])

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next)
    localStorage.setItem(STORAGE_KEY, next)
  }, [])

  const resolved = effectiveTheme(theme)

  // Re-apply when the OS preference changes while in system mode.
  useEffect(() => {
    if (theme !== 'system' || typeof window === 'undefined' || !window.matchMedia) return
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const handler = () => {
      // resolved is derived; the component re-renders via theme state,
      // but we need to re-apply data-theme immediately.
      document.documentElement.setAttribute('data-theme', resolveSystemTheme())
    }
    media.addEventListener('change', handler)
    return () => media.removeEventListener('change', handler)
  }, [theme])

  return { theme, toggleTheme, setTheme, resolved }
}
