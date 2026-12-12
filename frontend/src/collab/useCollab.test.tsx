import { renderHook } from '@testing-library/react'
import * as encoding from 'lib0/encoding'
import * as Y from 'yjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken, setToken } from '../api/tokenStore'
import type { Element } from '../engine/types'
import { writeScene } from './scene'
import { useCollab } from './useCollab'

/** Minimal WebSocket stand-in, installed as the global constructor. */
class FakeSocket {
  static last: FakeSocket | null = null
  readyState = 0
  binaryType = ''
  readonly url: string
  readonly sent: Uint8Array[] = []
  onopen: (() => void) | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  onclose: (() => void) | null = null

  constructor(url: string) {
    this.url = url
    FakeSocket.last = this
  }

  send(data: Uint8Array): void {
    this.sent.push(data)
  }

  close(): void {
    this.readyState = 3
    this.onclose?.()
  }

  fireOpen(): void {
    this.readyState = 1
    this.onopen?.()
  }

  fireMessage(data: unknown): void {
    this.onmessage?.({ data })
  }
}

function rect(id: string): Element {
  return {
    id,
    type: 'rectangle',
    x: 0,
    y: 0,
    w: 120,
    h: 60,
    rotation: 0,
    style: {
      stroke: '#0f172a',
      fill: '#ffffff',
      strokeWidth: 2,
      opacity: 1,
      fontFamily: 'system-ui',
      fontSize: 16,
      textAlign: 'center',
    },
  }
}

/** A sync-update frame carrying a whole scene built by another browser. */
function remoteScene(elements: Element[]): Uint8Array {
  const remote = new Y.Doc()
  writeScene(remote, elements)
  const encoder = encoding.createEncoder()
  encoding.writeVarUint(encoder, 0) // sync
  encoding.writeVarUint(encoder, 2) // update
  encoding.writeVarUint8Array(encoder, Y.encodeStateAsUpdate(remote))
  return encoding.toUint8Array(encoder)
}

describe('useCollab', () => {
  beforeEach(() => {
    FakeSocket.last = null
    vi.stubGlobal('WebSocket', FakeSocket)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearToken()
  })

  it('streams local writes and hands remote scenes to onRemote', () => {
    setToken('jwt')
    const onRemote = vi.fn()
    const { result, unmount } = renderHook(() => useCollab('p1', onRemote))

    const socket = FakeSocket.last
    expect(socket?.url).toBe('ws://localhost:8001/ws/projects/p1?token=jwt')
    socket?.fireOpen()
    expect(socket?.sent).toHaveLength(1) // the opening sync step1

    // A local edit goes out — and is not reported back as "remote".
    result.current.write([rect('a')])
    expect(socket?.sent).toHaveLength(2)
    expect(onRemote).not.toHaveBeenCalled()

    // A scene from another browser arrives exactly once, merged with ours.
    socket?.fireMessage(remoteScene([rect('b')]))
    expect(onRemote).toHaveBeenCalledTimes(1)
    const pushed = onRemote.mock.calls[0][0] as Element[]
    expect(pushed.map((element) => element.id).sort()).toEqual(['a', 'b'])

    unmount()
    expect(socket?.readyState).toBe(3) // the socket closes with the editor
  })

  it('stays offline without a stored token', () => {
    clearToken()
    const onRemote = vi.fn()
    const { result } = renderHook(() => useCollab('p1', onRemote))

    expect(FakeSocket.last).toBeNull()
    expect(() => result.current.write([rect('a')])).not.toThrow()
    expect(onRemote).not.toHaveBeenCalled()
  })
})
