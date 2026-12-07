import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, fetchMe, login, register } from './client'
import { clearToken, setToken } from './tokenStore'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('api client', () => {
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

  it('posts credentials to /auth/login and returns the token', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { access_token: 'jwt-token' }))

    const result = await login('alice@example.com', 'correct-horse')

    expect(result.access_token).toBe('jwt-token')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url.endsWith('/auth/login')).toBe(true)
    expect(init.method).toBe('POST')
    expect(init.body).toBe(
      JSON.stringify({ email: 'alice@example.com', password: 'correct-horse' }),
    )
    // Credentials are never sent with the old token attached.
    expect(init.headers as Record<string, string>).not.toHaveProperty('Authorization')
  })

  it('attaches the stored bearer token to authenticated calls', async () => {
    setToken('stored-jwt')
    fetchMock.mockResolvedValue(jsonResponse(200, { id: 'u1', email: 'alice@example.com' }))

    await fetchMe()

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer stored-jwt')
  })

  it('sends an explicit token override instead of the stored one', async () => {
    setToken('stored-jwt')
    fetchMock.mockResolvedValue(jsonResponse(200, { id: 'u1' }))

    await fetchMe('fresh-jwt')

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer fresh-jwt')
  })

  it('turns a 401 into an ApiError carrying the backend detail', async () => {
    fetchMock.mockResolvedValue(jsonResponse(401, { detail: 'Incorrect email or password' }))

    const attempt = login('alice@example.com', 'wrong')

    await expect(attempt).rejects.toBeInstanceOf(ApiError)
    await expect(attempt).rejects.toMatchObject({
      status: 401,
      message: 'Incorrect email or password',
    })
  })

  it('falls back to a status line when the error body is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html>500</html>', { status: 500 }))

    await expect(login('a@b.c', 'pw')).rejects.toMatchObject({
      status: 500,
      message: 'Request failed (500)',
    })
  })

  it('reports network failures as a reachability error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(login('a@b.c', 'pw')).rejects.toMatchObject({
      status: 0,
      message: 'Cannot reach the server',
    })
  })

  it('posts registration without a token', async () => {
    setToken('stale-jwt')
    fetchMock.mockResolvedValue(jsonResponse(201, { id: 'u1', email: 'alice@example.com' }))

    const user = await register({ email: 'alice@example.com', password: 'correct-horse' })

    expect(user.id).toBe('u1')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url.endsWith('/auth/register')).toBe(true)
    expect(init.headers as Record<string, string>).not.toHaveProperty('Authorization')
  })
})
