import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken, setToken } from './api/tokenStore'
import App from './App'

const USER = {
  id: 'u1',
  email: 'alice@example.com',
  full_name: null,
  created_at: '2026-12-07T00:00:00Z',
}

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

/** fetch mock covering the session restore plus the dashboard/editor loads. */
function stubFetch() {
  const fetchMock = vi.fn((url: string) => {
    if (url.endsWith('/auth/me')) return Promise.resolve(jsonResponse(200, USER))
    if (url.endsWith('/projects/p1')) return Promise.resolve(jsonResponse(200, PROJECT))
    if (url.endsWith('/projects')) return Promise.resolve(jsonResponse(200, [PROJECT]))
    return Promise.resolve(jsonResponse(404, { detail: 'Not found' }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(<App />)
}

describe('App', () => {
  beforeEach(() => {
    localStorage.clear()
    // jsdom has no canvas implementation; the engine guards on a null context.
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: () => null,
      configurable: true,
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearToken()
    window.history.pushState({}, '', '/')
  })

  it('redirects signed-out visitors to the sign-in page', async () => {
    renderAt('/')

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
  })

  it('shows the sign-in page on /login', async () => {
    renderAt('/login')

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
  })

  it('shows the registration page on /register', async () => {
    renderAt('/register')

    expect(await screen.findByRole('heading', { name: 'Create account' })).toBeInTheDocument()
  })

  it('renders the dashboard for a signed-in user', async () => {
    setToken('stored-jwt')
    stubFetch()

    renderAt('/projects')

    expect(await screen.findByRole('link', { name: 'My diagram' })).toHaveAttribute(
      'href',
      '/projects/p1',
    )
    expect(screen.getByRole('heading', { name: 'Projects' })).toBeInTheDocument()
  })

  it('opens the editor route with the canvas for a signed-in user', async () => {
    setToken('stored-jwt')
    stubFetch()

    const { container } = renderAt('/projects/p1')

    expect(await screen.findByRole('heading', { name: 'My diagram' })).toBeInTheDocument()
    expect(container.querySelector('[data-testid="canvas"]')).not.toBeNull()
  })

  it('redirects unknown routes into the app', async () => {
    renderAt('/no/such/page')

    // Signed out: the chain settles on the sign-in page.
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
  })
})
