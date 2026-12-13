import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ShareDialog from './ShareDialog'
import {
  createShare,
  deleteShare,
  listShares,
  type Share,
} from '../api/projects'

const SHARES: Share[] = [
  {
    id: 's1',
    project_id: 'p1',
    token: 'view-token',
    role: 'view',
    created_at: '2026-12-13T10:00:00Z',
    url: 'http://localhost:5174/projects/p1?share=view-token',
  },
  {
    id: 's2',
    project_id: 'p1',
    token: 'edit-token',
    role: 'edit',
    created_at: '2026-12-13T11:00:00Z',
    url: 'http://localhost:5174/projects/p1?share=edit-token',
  },
]

vi.mock('../api/projects', () => ({
  listShares: vi.fn(),
  createShare: vi.fn(),
  deleteShare: vi.fn(),
}))

function renderDialog(open = true) {
  return render(<ShareDialog projectId="p1" open={open} onClose={vi.fn()} />)
}

describe('ShareDialog', () => {
  let clipboardWrite: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.resetAllMocks()
    clipboardWrite = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: clipboardWrite },
      configurable: true,
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders nothing when closed', () => {
    renderDialog(false)
    expect(screen.queryByText('Share project')).not.toBeInTheDocument()
  })

  it('lists live links and lets you copy and revoke them', async () => {
    vi.mocked(listShares).mockResolvedValue({ items: SHARES })
    renderDialog()

    await waitFor(() => expect(screen.getByText('Live links')).toBeInTheDocument())

    // Both roles show up.
    const roles = screen.getAllByTestId('share-role').map((el) => el.textContent)
    expect(roles).toEqual(['view', 'edit'])

    // Copy the first link's URL to the clipboard.
    await fireEvent.click(screen.getAllByText('Copy')[0])
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(SHARES[0].url)

    // Revoke the edit link.
    await fireEvent.click(screen.getAllByText('Revoke')[1])
    expect(deleteShare).toHaveBeenCalledWith('p1', 's2')
  })

  it('creates a link with the selected role', async () => {
    vi.mocked(listShares).mockResolvedValue({ items: [] })
    vi.mocked(createShare).mockResolvedValue(SHARES[0])
    renderDialog()

    await waitFor(() => expect(screen.getByText(/No links yet./)).toBeInTheDocument())

    await fireEvent.click(screen.getByText('Create link'))
    await waitFor(() => expect(createShare).toHaveBeenCalledWith('p1', 'view'))
  })

  it('reports an error when listing fails', async () => {
    vi.mocked(listShares).mockRejectedValue(new Error('down'))
    renderDialog()

    await waitFor(() =>
      expect(screen.getByText(/Could not load shares/)).toBeInTheDocument(),
    )
  })
})
