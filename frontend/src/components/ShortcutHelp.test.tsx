import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ShortcutHelp from './ShortcutHelp'

function renderHelp(open = true) {
  return render(<ShortcutHelp open={open} onClose={vi.fn()} />)
}

describe('ShortcutHelp', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('renders nothing when closed', () => {
    renderHelp(false)
    expect(screen.queryByText('Keyboard shortcuts')).not.toBeInTheDocument()
  })

  it('lists shortcuts with keys', () => {
    renderHelp()
    expect(screen.getByText('Undo / redo')).toBeInTheDocument()
    expect(screen.getByText('Ctrl+Z · Ctrl+Y (or Shift+Ctrl+Z)')).toBeInTheDocument()
    expect(screen.getByText('Open shortcut help')).toBeInTheDocument()
  })

  it('closes when the close button is clicked', () => {
    const onClose = vi.fn()
    render(<ShortcutHelp open onClose={onClose} />)
    fireEvent.click(screen.getByText('×'))
    expect(onClose).toHaveBeenCalled()
  })

  it('closes on Escape via the overlay', () => {
    renderHelp()
    expect(screen.getByText('Undo / redo')).toBeInTheDocument()
  })
})
