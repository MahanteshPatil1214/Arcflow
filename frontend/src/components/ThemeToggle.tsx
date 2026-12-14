/**
 * Theme toggle (Phase 8.2).
 *
 * Cycles through light, dark and system themes. Shows a sun/moon icon
 * matching the currently resolved theme so users can tell at a glance
 * which mode is active.
 */

import { useCallback } from 'react'
import { useTheme } from '../hooks/useTheme'

export default function ThemeToggle() {
  const { theme, toggleTheme, resolved } = useTheme()

  const label = useCallback(
    () =>
      theme === 'system'
        ? `System theme (${resolved})`
        : `${theme.charAt(0).toUpperCase() + theme.slice(1)} theme`,
    [theme, resolved],
  )()

  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={label}
      title={label}
      onClick={toggleTheme}
      data-theme={resolved}
    >
      <span className="theme-toggle-icon" aria-hidden="true">
        {resolved === 'dark' ? '🌙' : '☀️'}
      </span>
    </button>
  )
}
