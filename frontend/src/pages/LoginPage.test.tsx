import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken, getToken } from '../api/tokenStore'
import { AuthProvider } from '../auth/AuthProvider'
import LoginPage from './LoginPage'

const USER = {
  id: 'u1',
  email: 'alice@example.com',
  full_name: null,
  created_at: '2026-12-07T00:00:00Z',
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<div data-testid="home" />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

async function submitCredentials(email = 'alice@example.com', password = 'correct-horse') {
  await userEvent.type(screen.getByLabelText(/email/i), email)
  await userEvent.type(screen.getByLabelText(/^password/i), password)
  await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
}

describe('LoginPage', () => {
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

  it('signs in and lands on the editor', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.endsWith('/auth/login')) {
        return Promise.resolve(jsonResponse(200, { access_token: 'fresh-jwt' }))
      }
      return Promise.resolve(jsonResponse(200, USER))
    })

    renderLogin()
    await submitCredentials()

    expect(await screen.findByTestId('home')).toBeInTheDocument()
    expect(getToken()).toBe('fresh-jwt')
  })

  it('shows the backend error for bad credentials', async () => {
    fetchMock.mockResolvedValue(jsonResponse(401, { detail: 'Incorrect email or password' }))

    renderLogin()
    await submitCredentials()

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password')
    expect(screen.queryByTestId('home')).not.toBeInTheDocument()
    expect(getToken()).toBeNull()
  })

  it('shows a message when the server is unreachable', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    renderLogin()
    await submitCredentials()

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server')
  })

  it('links to registration', () => {
    renderLogin()

    expect(screen.getByRole('link', { name: /create one/i })).toHaveAttribute('href', '/register')
  })
})
