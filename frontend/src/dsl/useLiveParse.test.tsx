/**
 * Debounced live parsing: one request per quiet period, only the newest
 * edit may update the state, and the last valid diagram survives an
 * invalid edit (spec §10).
 */

import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Element } from '../engine/types'
import { parseDiagram, type ParseOutcome } from './api'
import { PARSE_DEBOUNCE_MS, useLiveParse } from './useLiveParse'

vi.mock('./api', () => ({ parseDiagram: vi.fn() }))

const parseDiagramMock = vi.mocked(parseDiagram)

const NODE = { id: 'a', type: 'rectangle' } as unknown as Element
const DIAGNOSTIC = { line: 2, code: 'E_UNKNOWN', message: 'unknown node `gone`' }

function renderSource(source: string) {
  return renderHook(({ source: value }) => useLiveParse(value), { initialProps: { source } })
}

async function flushDebounce() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(PARSE_DEBOUNCE_MS)
  })
}

describe('useLiveParse', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    parseDiagramMock.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('stays idle when the editor opens empty', () => {
    const { result } = renderSource('')

    expect(result.current.status).toBe('idle')
    expect(parseDiagramMock).not.toHaveBeenCalled()
  })

  it('parses a restored draft without waiting for a keystroke', async () => {
    parseDiagramMock.mockResolvedValue({ ok: true, elements: [NODE] })
    const { result } = renderSource('node a A')

    await flushDebounce()

    expect(parseDiagramMock).toHaveBeenCalledWith('node a A')
    expect(result.current.status).toBe('valid')
    expect(result.current.elements).toEqual([NODE])
  })

  it('debounces a burst of keystrokes into one request with the final source', async () => {
    parseDiagramMock.mockResolvedValue({ ok: true, elements: [NODE] })
    const { result, rerender } = renderSource('')

    rerender({ source: 'n' })
    rerender({ source: 'node a' })
    rerender({ source: 'node a A' })
    await flushDebounce()

    expect(parseDiagramMock).toHaveBeenCalledTimes(1)
    expect(parseDiagramMock).toHaveBeenCalledWith('node a A')
    expect(result.current.status).toBe('valid')
  })

  it('reports "parsing" while the request is in flight', async () => {
    parseDiagramMock.mockReturnValue(new Promise(() => {})) // never settles
    const { result, rerender } = renderSource('')

    rerender({ source: 'node a A' })
    await flushDebounce()

    expect(result.current.status).toBe('parsing')
  })

  it('keeps the last valid diagram while the source is invalid', async () => {
    parseDiagramMock
      .mockResolvedValueOnce({ ok: true, elements: [NODE] })
      .mockResolvedValue({ ok: false, errors: [DIAGNOSTIC] })
    const { result, rerender } = renderSource('')

    rerender({ source: 'node a A' })
    await flushDebounce()
    expect(result.current.elements).toEqual([NODE])

    rerender({ source: 'node a A\nedge a -> gone' })
    await flushDebounce()

    expect(result.current.status).toBe('invalid')
    expect(result.current.errors).toEqual([DIAGNOSTIC])
    expect(result.current.elements).toEqual([NODE]) // spec §10: keep it on screen
  })

  it('ignores a slow response overtaken by a newer edit', async () => {
    let settleFirst: ((outcome: ParseOutcome) => void) | undefined
    parseDiagramMock
      .mockImplementationOnce(() => new Promise<ParseOutcome>((resolve) => (settleFirst = resolve)))
      .mockResolvedValueOnce({ ok: true, elements: [NODE] })
    const { result, rerender } = renderSource('')

    rerender({ source: 'stale' })
    await flushDebounce() // first request is now in flight

    rerender({ source: 'fresh' })
    await flushDebounce() // second request resolves immediately
    expect(result.current.elements).toEqual([NODE])

    await act(async () => {
      settleFirst?.({ ok: true, elements: [{ id: 'stale' } as unknown as Element] })
    })

    expect(result.current.elements).toEqual([NODE]) // the stale reply is dropped
  })

  it('surfaces a failed request and recovers on the next edit', async () => {
    parseDiagramMock
      .mockRejectedValueOnce(new Error('Cannot reach the server'))
      .mockResolvedValueOnce({ ok: true, elements: [NODE] })
    const { result, rerender } = renderSource('')

    rerender({ source: 'node a A' })
    await flushDebounce()
    expect(result.current.status).toBe('failed')
    expect(result.current.failure).toBe('Cannot reach the server')

    rerender({ source: 'node a B' })
    await flushDebounce()
    expect(result.current.status).toBe('valid')
    expect(result.current.failure).toBeNull()
    expect(result.current.elements).toEqual([NODE])
  })

  it('parses a cleared document back to an empty diagram', async () => {
    parseDiagramMock.mockResolvedValue({ ok: true, elements: [] })
    const { result, rerender } = renderSource('node a A')

    await flushDebounce()
    rerender({ source: '' })
    await flushDebounce()

    expect(parseDiagramMock).toHaveBeenLastCalledWith('')
    expect(result.current.elements).toEqual([])
    expect(result.current.status).toBe('valid')
  })
})
