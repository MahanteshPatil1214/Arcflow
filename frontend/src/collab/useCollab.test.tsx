import { renderHook } from '@testing-library/react'
import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as Y from 'yjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken, setToken } from '../api/tokenStore'
import type { Element } from '../engine/types'
import { type Peer, type PresenceUser } from './presence'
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

/** One remote browser, whose awareness frames keep a stable client id. */
class FakePeer {
  private readonly doc = new Y.Doc()
  private readonly awareness = new awarenessProtocol.Awareness(this.doc)

  frame(state: Record<string, unknown>): Uint8Array {
    this.awareness.setLocalState(state)
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, 1) // awareness
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID]),
    )
    return encoding.toUint8Array(encoder)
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

function decodeFrame(frame: Uint8Array): { type: number; subtype?: number } {
  const decoder = decoding.createDecoder(frame)
  const type = decoding.readVarUint(decoder)
  return type === 0 ? { type, subtype: decoding.readVarUint(decoder) } : { type }
}

/** Decode an awareness frame back into the states it carries. */
function awarenessStates(frame: Uint8Array): Map<number, unknown> {
  const decoder = decoding.createDecoder(frame)
  expect(decoding.readVarUint(decoder)).toBe(1)
  const probe = new awarenessProtocol.Awareness(new Y.Doc())
  probe.setLocalState(null) // drop the empty seed the constructor plants
  awarenessProtocol.applyAwarenessUpdate(probe, decoding.readVarUint8Array(decoder), null)
  return probe.getStates()
}

function onlyState(frame: Uint8Array): unknown {
  return [...awarenessStates(frame).values()][0]
}

const IDENTITY: PresenceUser = { id: 'u1', name: 'Ada', color: '#2563eb' }

function connect(user: PresenceUser | null, onPeers?: (peers: Peer[]) => void) {
  const onScene = vi.fn()
  const hook = renderHook(() => useCollab({ projectId: 'p1', user, onScene, onPeers }))
  const socket = FakeSocket.last
  if (socket === null) throw new Error('no socket was opened')
  socket.fireOpen()
  return { ...hook, socket, onScene }
}

describe('useCollab', () => {
  beforeEach(() => {
    FakeSocket.last = null
    vi.stubGlobal('WebSocket', FakeSocket)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    clearToken()
  })

  it('streams local writes and hands remote scenes to onScene', () => {
    setToken('jwt')
    const { result, socket, onScene } = connect(null)

    expect(socket.url).toBe('ws://localhost:8001/ws/projects/p1?token=jwt')
    expect(decodeFrame(socket.sent[0])).toEqual({ type: 0, subtype: 0 }) // step1

    // A local edit goes out — and is not reported back as "remote".
    result.current.write([rect('a')])
    expect(socket.sent).toHaveLength(2)
    expect(onScene).not.toHaveBeenCalled()

    // A scene from another browser arrives exactly once, merged with ours.
    socket.fireMessage(remoteScene([rect('b')]))
    expect(onScene).toHaveBeenCalledTimes(1)
    const pushed = onScene.mock.calls[0][0] as Element[]
    expect(pushed.map((element) => element.id).sort()).toEqual(['a', 'b'])

    socket.close()
    expect(socket.readyState).toBe(3) // the socket closes with the editor
  })

  it('stays offline without a stored token', () => {
    clearToken()
    const onScene = vi.fn()
    const { result } = renderHook(() => useCollab({ projectId: 'p1', user: IDENTITY, onScene }))

    expect(FakeSocket.last).toBeNull()
    expect(() => result.current.write([rect('a')])).not.toThrow()
    expect(() => result.current.setCursor({ x: 1, y: 1 })).not.toThrow()
    expect(onScene).not.toHaveBeenCalled()
  })

  it('publishes identity and cursor as soon as the socket is open', () => {
    setToken('jwt')
    const { result, socket } = connect(IDENTITY)

    // Identity published while still opening was dropped; the handshake
    // and the re-announcement on open are what peers actually receive.
    expect(decodeFrame(socket.sent[0])).toEqual({ type: 0, subtype: 0 })
    expect(onlyState(socket.sent[1])).toEqual({ user: IDENTITY })

    result.current.setCursor({ x: 10, y: 20 })
    expect(onlyState(socket.sent[2])).toEqual({ user: IDENTITY, cursor: { x: 10, y: 20 } })
  })

  it('hands peer lists to onPeers as peers join, move and leave', () => {
    setToken('jwt')
    const onPeers = vi.fn()
    const { socket } = connect(null, onPeers)
    const peer = new FakePeer()
    const identity = { id: 'u2', name: 'Grace', color: '#059669' }

    socket.fireMessage(peer.frame({ user: identity, cursor: { x: 5, y: 6 } }))
    expect(onPeers).toHaveBeenLastCalledWith([{ user: identity, cursor: { x: 5, y: 6 } }])

    socket.fireMessage(peer.frame({ user: identity, cursor: { x: 9, y: 10 } }))
    expect(onPeers).toHaveBeenLastCalledWith([{ user: identity, cursor: { x: 9, y: 10 } }])

    // The same picture again must not churn React state.
    const before = onPeers.mock.calls.length
    socket.fireMessage(peer.frame({ user: identity, cursor: { x: 9, y: 10 } }))
    expect(onPeers).toHaveBeenCalledTimes(before)

    // A peer with no usable identity is ignored rather than crashing.
    socket.fireMessage(peer.frame({ cursor: { x: 1, y: 1 } }))
    expect(onPeers).toHaveBeenLastCalledWith([])
  })

  it('throttles pointer moves but always reports a leave', () => {
    setToken('jwt')
    let now = 1_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    const { result, socket } = connect(null)

    result.current.setCursor({ x: 1, y: 1 })
    const afterFirst = socket.sent.length

    now += 10 // inside the throttle window
    result.current.setCursor({ x: 2, y: 2 })
    expect(socket.sent).toHaveLength(afterFirst)

    now += 100 // past it
    result.current.setCursor({ x: 3, y: 3 })
    expect(socket.sent).toHaveLength(afterFirst + 1)

    result.current.setCursor(null) // leaving is never throttled
    expect(socket.sent).toHaveLength(afterFirst + 2)
  })
})
