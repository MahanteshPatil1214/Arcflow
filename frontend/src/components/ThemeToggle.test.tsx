import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ThemeToggle from './ThemeToggle'
import { useTheme } from '../hooks/useTheme'

const mockUseTheme = vi.mocked(useTheme)

vi.mock('../hooks/useTheme', () => ({
  useTheme: vi.fn(() => ({
    theme: 'light',
    toggleTheme: vi.fn(),
    setTheme: vi.fn(),
    resolved: 'light',
  })),
}))

function renderToggle() {
  return render(<ThemeToggle />)
}

describe('ThemeToggle', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mockUseTheme.mockReturnValue({
      theme: 'light',
      toggleTheme: vi.fn(),
      setTheme: vi.fn(),
      resolved: 'light',
    })
  })

  it('renders a toggle button with a sun icon in light mode', () => {
    renderToggle()
    expect(screen.getByRole('button', { name: /Light theme/ })).toBeInTheDocument()
    expect(screen.getByText('☀️')).toBeInTheDocument()
  })

  it('renders a moon icon in dark mode', () => {
    mockUseTheme.mockReturnValue({
      theme: 'dark',
      toggleTheme: vi.fn(),
      setTheme: vi.fn(),
      resolved: 'dark',
    })
    renderToggle()
    expect(screen.getByRole('button', { name: /Dark theme/ })).toBeInTheDocument()
    expect(screen.getByText('🌙')).toBeInTheDocument()
  })

  it('calls toggleTheme when clicked', () => {
    renderToggle()
    fireEvent.click(screen.getByRole('button'))
    expect(mockUseTheme().toggleTheme).toHaveBeenCalled()
  })
})
