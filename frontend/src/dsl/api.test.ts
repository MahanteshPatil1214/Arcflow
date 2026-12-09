import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { setToken, clearToken } from '../api/tokenStore'
import { parseDiagram } from './api'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const NODE = {
  kind: 'node',
  id: 'a',
  type: 'rectangle',
  x: 0,
  y: 0,
  w: 120,
  h: 48,
  rotation: 0,
  text: 'A',
  style: { stroke: '#0f172a', fill: '#ffffff', strokeWidth: 2, fontSize: 16, opacity: 1 },
}

describe('parseDiagram', () => {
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

  it('returns the positioned elements from a 200', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { elements: [NODE] }))

    const outcome = await parseDiagram('node a A')

    expect(outcome).toEqual({ ok: true, elements: [NODE] })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url.endsWith('/diagrams/parse')).toBe(true)
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ source: 'node a A' }))
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-token')
  })

  it('turns the 422 diagnostics into an outcome, not an exception', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(422, {
        errors: [{ line: 2, code: 'E_UNKNOWN', message: 'unknown node `gone`', column: null }],
      }),
    )

    const outcome = await parseDiagram('node a A\nedge a -> gone')

    expect(outcome).toEqual({
      ok: false,
      errors: [{ line: 2, code: 'E_UNKNOWN', message: 'unknown node `gone`', column: null }],
    })
  })

  it('rethrows failures that are not parse diagnostics', async () => {
    fetchMock.mockResolvedValue(jsonResponse(401, { detail: 'Could not validate credentials' }))

    await expect(parseDiagram('node a A')).rejects.toBeInstanceOf(ApiError)

    fetchMock.mockRejectedValue(new TypeError('network down'))
    await expect(parseDiagram('node a A')).rejects.toThrow('Cannot reach the server')
  })
})
