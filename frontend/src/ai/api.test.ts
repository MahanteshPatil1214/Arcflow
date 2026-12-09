import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { setToken, clearToken } from '../api/tokenStore'
import { generateDiagram } from './api'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const ELEMENT = {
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

describe('generateDiagram', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    setToken('jwt-token')
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearToken()
  })

  it('posts the prompt and returns source plus elements', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { source: 'a > b', elements: [ELEMENT] }))

    const diagram = await generateDiagram('two connected boxes')

    expect(diagram).toEqual({ source: 'a > b', elements: [ELEMENT] })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url.endsWith('/diagrams/generate')).toBe(true)
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ prompt: 'two connected boxes' }))
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-token')
  })

  it('propagates backend failures with their detail message', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(503, { detail: 'AI generation is not configured', errors: [] }),
    )

    await expect(generateDiagram('x')).rejects.toThrow('AI generation is not configured')

    fetchMock.mockRejectedValue(new TypeError('network down'))
    await expect(generateDiagram('x')).rejects.toBeInstanceOf(ApiError)
    await expect(generateDiagram('x')).rejects.toThrow('Cannot reach the server')
  })
})
