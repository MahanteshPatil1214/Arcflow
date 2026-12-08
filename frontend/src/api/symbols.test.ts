import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './client'
import { clearToken, setToken } from './tokenStore'
import { fetchSymbols } from './symbols'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const SETS = [
  {
    category: 'Basics',
    symbols: [
      {
        id: 'basics/card',
        name: 'Card',
        category: 'Basics',
        tags: ['box'],
        svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"/>',
      },
    ],
  },
]

describe('symbols api', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    localStorage.clear()
    setToken('jwt-token')
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearToken()
  })

  it('loads the sets from the endpoint', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { sets: SETS }))

    const sets = await fetchSymbols()

    expect(sets).toEqual(SETS)
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url.endsWith('/libraries/symbols')).toBe(true)
  })

  it('works without a session (the catalog is public)', async () => {
    clearToken()
    fetchMock.mockResolvedValue(jsonResponse(200, { sets: [] }))

    await expect(fetchSymbols()).resolves.toEqual([])

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect((init.headers as Record<string, string> | undefined)?.Authorization).toBeUndefined()
  })

  it('surfaces backend failures so callers can fall back', async () => {
    fetchMock.mockResolvedValue(jsonResponse(500, { detail: 'Catalog unavailable' }))

    await expect(fetchSymbols()).rejects.toBeInstanceOf(ApiError)
  })
})
