import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken } from '../api/tokenStore'
import { AuthProvider } from '../auth/AuthProvider'
import DashboardPage from './DashboardPage'

function summary(id: string, name: string) {
  return {
    id,
    name,
    owner_id: 'u1',
    created_at: '2026-12-07T00:00:00Z',
    updated_at: '2026-12-07T00:00:00Z',
  }
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderDashboard() {
  return render(
    <MemoryRouter initialEntries={['/projects']}>
      <AuthProvider>
        <Routes>
          <Route path="/projects" element={<DashboardPage />} />
          <Route path="/login" element={<div data-testid="login-page" />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('DashboardPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    localStorage.clear()
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearToken()
  })

  it('lists my projects with links into the editor', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, [summary('p1', 'First'), summary('p2', 'Second')]),
    )

    renderDashboard()

    expect(await screen.findByRole('link', { name: 'First' })).toHaveAttribute(
      'href',
      '/projects/p1',
    )
    expect(screen.getByRole('link', { name: 'Second' })).toHaveAttribute('href', '/projects/p2')
  })

  it('shows an empty state when there is nothing yet', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, []))

    renderDashboard()

    expect(await screen.findByTestId('dashboard-empty')).toHaveTextContent('No projects yet')
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('shows an error when the list fails to load', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500, { detail: 'Database hiccup' }))

    renderDashboard()

    expect(await screen.findByRole('alert')).toHaveTextContent('Database hiccup')
  })

  it('creates a project and shows it in the list', async () => {
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        expect(init.body).toBe(JSON.stringify({ name: 'Fresh diagram' }))
        return Promise.resolve(jsonResponse(201, { ...summary('p9', 'Fresh diagram') }))
      }
      return Promise.resolve(jsonResponse(200, []))
    })
    renderDashboard()
    await screen.findByTestId('dashboard-empty')

    await userEvent.type(screen.getByLabelText('New project name'), 'Fresh diagram')
    await userEvent.click(screen.getByRole('button', { name: 'New project' }))

    expect(await screen.findByRole('link', { name: 'Fresh diagram' })).toHaveAttribute(
      'href',
      '/projects/p9',
    )
    expect(screen.getByLabelText('New project name')).toHaveValue('')
  })

  it('reports a failed create without losing the form text', async () => {
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return Promise.resolve(jsonResponse(422, { detail: 'Name already used' }))
      }
      return Promise.resolve(jsonResponse(200, []))
    })
    renderDashboard()
    await screen.findByTestId('dashboard-empty')

    await userEvent.type(screen.getByLabelText('New project name'), 'Fresh diagram')
    await userEvent.click(screen.getByRole('button', { name: 'New project' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Name already used')
    expect(screen.getByLabelText('New project name')).toHaveValue('Fresh diagram')
  })

  it('renames a project inline', async () => {
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        expect(init.body).toBe(JSON.stringify({ name: 'Renamed' }))
        return Promise.resolve(jsonResponse(200, summary('p1', 'Renamed')))
      }
      return Promise.resolve(jsonResponse(200, [summary('p1', 'First')]))
    })
    renderDashboard()
    await screen.findByRole('link', { name: 'First' })

    await userEvent.click(screen.getByRole('button', { name: 'Rename' }))
    const input = screen.getByLabelText('Project name')
    expect(input).toHaveValue('First')
    await userEvent.clear(input)
    await userEvent.type(input, 'Renamed')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('link', { name: 'Renamed' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Project name')).not.toBeInTheDocument()
  })

  it('cancels a rename without calling the API', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, [summary('p1', 'First')]))
    renderDashboard()
    await screen.findByRole('link', { name: 'First' })

    await userEvent.click(screen.getByRole('button', { name: 'Rename' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.getByRole('link', { name: 'First' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1) // the initial list only
  })

  it('deletes only after an explicit confirmation', async () => {
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      return Promise.resolve(jsonResponse(200, [summary('p1', 'Doomed')]))
    })
    renderDashboard()
    await screen.findByRole('link', { name: 'Doomed' })

    // First click only arms the button.
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByRole('button', { name: 'Confirm delete' })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))

    expect(await screen.findByTestId('dashboard-empty')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Doomed' })).not.toBeInTheDocument()
  })

  it('shows a sign-in link when there is no session', async () => {
    // No token -> RequireAuth would redirect in the real app; here we
    // verify the chip links to sign-in, which is the signed-out entry.
    fetchMock.mockResolvedValue(jsonResponse(401, { detail: 'Could not validate credentials' }))

    renderDashboard()

    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
  })
})
