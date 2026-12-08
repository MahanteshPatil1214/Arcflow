import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Element } from '../engine/types'
import { AUTOSAVE_DELAY_MS, useAutosave } from './useAutosave'

const ELEMENTS = [{ id: 'e1', type: 'rectangle' }] as unknown as Element[]

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('useAutosave', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.useFakeTimers()
    fetchMock = vi.fn(() => Promise.resolve(jsonResponse(200, {})))
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('marks the document dirty and saves after the debounce', async () => {
    const { result } = renderHook(() => useAutosave('p1'))

    act(() => result.current.queue(ELEMENTS))
    expect(result.current.status).toBe('dirty')
    expect(fetchMock).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body as string)).toEqual({ scene: { elements: ELEMENTS } })
    expect(result.current.status).toBe('saved')
  })

  it('coalesces rapid changes into a single request with the latest scene', async () => {
    const { result } = renderHook(() => useAutosave('p1'))

    act(() => {
      result.current.queue([{ id: 'a' }] as unknown as Element[])
      result.current.queue([{ id: 'b' }] as unknown as Element[])
      result.current.queue(ELEMENTS)
    })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({ scene: { elements: ELEMENTS } })
    expect(result.current.status).toBe('saved')
  })

  it('shows "saving" while the request is in flight', async () => {
    let resolveRequest: (response: Response) => void = () => {}
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveRequest = resolve
      }),
    )
    const { result } = renderHook(() => useAutosave('p1'))

    act(() => result.current.queue(ELEMENTS))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
    })
    expect(result.current.status).toBe('saving')

    await act(async () => {
      resolveRequest(jsonResponse(200, {}))
    })
    expect(result.current.status).toBe('saved')
  })

  it('keeps changes made during a save and queues a follow-up save', async () => {
    let resolveRequest: (response: Response) => void = () => {}
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          resolveRequest = resolve
        }),
    )
    const { result } = renderHook(() => useAutosave('p1'))

    act(() => result.current.queue(ELEMENTS))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
    })
    expect(result.current.status).toBe('saving')

    // A new commit lands while the first request is in flight.
    const later = [{ id: 'e2' }] as unknown as Element[]
    act(() => result.current.queue(later))
    await act(async () => {
      resolveRequest(jsonResponse(200, {}))
    })
    expect(result.current.status).toBe('dirty')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [, init] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({ scene: { elements: later } })
    expect(result.current.status).toBe('saved')
  })

  it('reports a failed save and retries on demand', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(500, { detail: 'Database hiccup' }))
    const { result } = renderHook(() => useAutosave('p1'))

    act(() => result.current.queue(ELEMENTS))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOSAVE_DELAY_MS)
    })
    expect(result.current.status).toBe('error')

    act(() => result.current.retry())
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0) // let the retried promise settle
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.current.status).toBe('saved')
  })

  it('flushes pending work when the editor unmounts', async () => {
    const { result, unmount } = renderHook(() => useAutosave('p1'))
    act(() => result.current.queue(ELEMENTS))

    unmount()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({ scene: { elements: ELEMENTS } })
  })
})
