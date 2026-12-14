import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

/** Apply the stored theme before React mounts to avoid a flash. */
const STORAGE_KEY = 'arcflow.theme'
function applyStoredTheme(): void {
  const raw = localStorage.getItem(STORAGE_KEY)
  const theme: 'light' | 'dark' | 'system' =
    raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system'
  const effective =
    theme === 'system'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : theme
  document.documentElement.setAttribute('data-theme', effective)
}
applyStoredTheme()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
