import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken } from '../api/tokenStore'
import { AuthProvider } from '../auth/AuthProvider'
import EditorPage from './EditorPage'

const PROJECT = {
  id: 'p1',
  name: 'My diagram',
  owner_id: 'u1',
  created_at: '2026-12-07T00:00:00Z',
  updated_at: '2026-12-07T00:00:00Z',
  scene: { elements: [] },
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderEditor() {
  return render(
    <MemoryRouter initialEntries={['/projects/p1']}>
      <AuthProvider>
        <Routes>
          <Route path="/projects/:projectId" element={<EditorPage />} />
          <Route path="/projects" element={<div data-testid="dashboard" />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('EditorPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    localStorage.clear()
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    // jsdom has no canvas implementation; the engine guards on a null context.
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: () => null,
      configurable: true,
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearToken()
  })

  it('loads the project and opens the canvas', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, PROJECT))

    renderEditor()

    expect(await screen.findByRole('heading', { name: 'My diagram' })).toBeInTheDocument()
    expect(screen.getByTestId('canvas')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Projects' })).toHaveAttribute('href', '/projects')
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url.endsWith('/projects/p1')).toBe(true)
  })

  it('shows a loading state until the project arrives', async () => {
    fetchMock.mockReturnValue(new Promise(() => {})) // never resolves

    renderEditor()

    expect(await screen.findByText('Loading project…')).toBeInTheDocument()
    expect(screen.queryByTestId('canvas')).not.toBeInTheDocument()
  })

  it('shows a friendly error for a missing project', async () => {
    fetchMock.mockResolvedValue(jsonResponse(404, { detail: 'Project not found' }))

    renderEditor()

    expect(await screen.findByRole('alert')).toHaveTextContent('Project not found')
    expect(screen.getByRole('link', { name: 'Back to projects' })).toHaveAttribute(
      'href',
      '/projects',
    )
    expect(screen.queryByTestId('canvas')).not.toBeInTheDocument()
  })
})
