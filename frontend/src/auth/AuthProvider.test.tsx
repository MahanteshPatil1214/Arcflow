import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken, getToken, setToken } from '../api/tokenStore'
import { useAuth } from './context'
import { AuthProvider } from './AuthProvider'

const USER = {
  id: 'u1',
  email: 'alice@example.com',
  full_name: 'Alice',
  created_at: '2026-12-07T00:00:00Z',
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function Probe() {
  const { user, ready, signIn, signOut } = useAuth()
  return (
    <div>
      <span data-testid="ready">{String(ready)}</span>
      <span data-testid="user">{user?.email ?? '(signed out)'}</span>
      <button
        type="button"
        onClick={() => {
          // Failures are asserted through the UI state below, not here.
          void signIn('alice@example.com', 'correct-horse').catch(() => {})
        }}
      >
        sign in
      </button>
      <button type="button" onClick={signOut}>
        sign out
      </button>
    </div>
  )
}

function renderProbe() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  )
}

describe('AuthProvider', () => {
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

  it('starts signed out when no token is stored', () => {
    renderProbe()

    expect(screen.getByTestId('ready')).toHaveTextContent('true')
    expect(screen.getByTestId('user')).toHaveTextContent('(signed out)')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('restores the session from a stored token', async () => {
    setToken('stored-jwt')
    fetchMock.mockResolvedValue(jsonResponse(200, USER))

    renderProbe()

    expect(await screen.findByTestId('user')).toHaveTextContent('alice@example.com')
    expect(screen.getByTestId('ready')).toHaveTextContent('true')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url.endsWith('/auth/me')).toBe(true)
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer stored-jwt')
  })

  it('drops an invalid stored token', async () => {
    setToken('expired-jwt')
    fetchMock.mockResolvedValue(jsonResponse(401, { detail: 'Could not validate credentials' }))

    renderProbe()

    expect(await screen.findByTestId('ready')).toHaveTextContent('true')
    expect(screen.getByTestId('user')).toHaveTextContent('(signed out)')
    expect(getToken()).toBeNull()
  })

  it('signs in, persists the token and exposes the user', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.endsWith('/auth/login')) {
        return Promise.resolve(jsonResponse(200, { access_token: 'fresh-jwt' }))
      }
      return Promise.resolve(jsonResponse(200, USER))
    })
    renderProbe()

    await userEvent.click(screen.getByRole('button', { name: 'sign in' }))

    expect(await screen.findByTestId('user')).toHaveTextContent('alice@example.com')
    expect(getToken()).toBe('fresh-jwt')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('surfaces login failures and stays signed out', async () => {
    fetchMock.mockResolvedValue(jsonResponse(401, { detail: 'Incorrect email or password' }))
    renderProbe()

    await userEvent.click(screen.getByRole('button', { name: 'sign in' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))

    expect(screen.getByTestId('user')).toHaveTextContent('(signed out)')
    expect(getToken()).toBeNull()
    expect(screen.getByTestId('ready')).toHaveTextContent('true')
  })

  it('signs out and forgets the token', async () => {
    setToken('stored-jwt')
    fetchMock.mockResolvedValue(jsonResponse(200, USER))
    renderProbe()
    expect(await screen.findByTestId('user')).toHaveTextContent('alice@example.com')

    await userEvent.click(screen.getByRole('button', { name: 'sign out' }))

    expect(screen.getByTestId('user')).toHaveTextContent('(signed out)')
    expect(getToken()).toBeNull()
  })
})
