import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken, getToken } from '../api/tokenStore'
import { AuthProvider } from '../auth/AuthProvider'
import RegisterPage from './RegisterPage'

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

function renderRegister() {
  return render(
    <MemoryRouter initialEntries={['/register']}>
      <AuthProvider>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/" element={<div data-testid="home" />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

async function fillForm(password = 'correct-horse', confirmation = password) {
  await userEvent.type(screen.getByLabelText(/email/i), 'alice@example.com')
  await userEvent.type(screen.getByLabelText(/^password/i), password)
  await userEvent.type(screen.getByLabelText(/confirm password/i), confirmation)
}

describe('RegisterPage', () => {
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

  it('creates the account, signs in and lands on the editor', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/auth/register')) {
        expect(init?.body).toContain('"full_name"')
        return Promise.resolve(jsonResponse(201, USER))
      }
      if (url.endsWith('/auth/login')) {
        return Promise.resolve(jsonResponse(200, { access_token: 'fresh-jwt' }))
      }
      return Promise.resolve(jsonResponse(200, USER))
    })

    renderRegister()
    await fillForm()
    await userEvent.type(screen.getByLabelText(/name/i), 'Alice')
    await userEvent.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByTestId('home')).toBeInTheDocument()
    expect(getToken()).toBe('fresh-jwt')
    expect(fetchMock).toHaveBeenCalledTimes(3) // register, login, me
  })

  it('rejects a short password without calling the server', async () => {
    renderRegister()
    await fillForm('short', 'short')
    await userEvent.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Password must be at least 8 characters',
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('rejects mismatched passwords without calling the server', async () => {
    renderRegister()
    await fillForm('correct-horse', 'different-pass')
    await userEvent.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Passwords do not match')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('shows the backend error for a taken email', async () => {
    fetchMock.mockResolvedValue(jsonResponse(409, { detail: 'Email already registered' }))

    renderRegister()
    await fillForm()
    await userEvent.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Email already registered')
    expect(getToken()).toBeNull()
  })

  it('links to sign in', () => {
    renderRegister()

    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/login')
  })
})
