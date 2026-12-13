import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as syncProtocol from 'y-protocols/sync'
import * as Y from 'yjs'
import { describe, expect, it } from 'vitest'
import { CollabProvider, type CollabStatus } from './provider'

/** Minimal WebSocket stand-in: records sends, lets tests drive events. */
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

  /** Test driver: the connection opened. */
  fireOpen(): void {
    this.readyState = 1
    this.onopen?.()
  }

  /** Test driver: a frame arrived from the server. */
  fireMessage(data: unknown): void {
    this.onmessage?.({ data })
  }

  /** Test driver: the server closed the connection. */
  fireClose(): void {
    this.readyState = 3
    this.onclose?.()
  }
}

interface Frame {
  type: number
  subtype?: number
  payload: Uint8Array
}

/** Decode `[type][subtype?][varint][payload]` the way the server does. */
function decodeFrame(frame: Uint8Array): Frame {
  const decoder = decoding.createDecoder(frame)
  const type = decoding.readVarUint(decoder)
  if (type === 0) {
    return { type, subtype: decoding.readVarUint(decoder), payload: readPayload(decoder) }
  }
  return { type, payload: readPayload(decoder) }
}

function readPayload(decoder: decoding.Decoder): Uint8Array {
  return decoding.readVarUint8Array(decoder)
}

/** A sync step1 frame carrying `doc`'s state vector (what the server sends). */
function step1Frame(doc: Y.Doc): Uint8Array {
  const encoder = encoding.createEncoder()
  encoding.writeVarUint(encoder, 0)
  syncProtocol.writeSyncStep1(encoder, doc)
  return encoding.toUint8Array(encoder)
}

/** A sync frame of `subtype` (1 step2, 2 update) carrying `update`. */
function updateFrame(subtype: number, update: Uint8Array): Uint8Array {
  const encoder = encoding.createEncoder()
  encoding.writeVarUint(encoder, 0)
  encoding.writeVarUint(encoder, subtype)
  encoding.writeVarUint8Array(encoder, update)
  return encoding.toUint8Array(encoder)
}

function connect(doc: Y.Doc, statuses: CollabStatus[] = []): CollabProvider {
  const provider = new CollabProvider({
    url: 'ws://localhost:8001/ws/projects/p1?token=jwt',
    doc,
    onStatus: (status) => statuses.push(status),
    createSocket: (url) => new FakeSocket(url) as unknown as WebSocket,
  })
  provider.connect()
  FakeSocket.last?.fireOpen()
  return provider
}

describe('CollabProvider', () => {
  it('reports the connection lifecycle and opens with a sync step1', () => {
    const statuses: CollabStatus[] = []
    const provider = new CollabProvider({
      url: 'ws://x',
      doc: new Y.Doc(),
      onStatus: (status) => statuses.push(status),
      createSocket: (url) => new FakeSocket(url) as unknown as WebSocket,
    })
    expect(statuses).toEqual([])
    provider.connect()
    provider.connect() // idempotent
    expect(statuses).toEqual(['connecting'])

    FakeSocket.last?.fireOpen()

    expect(statuses).toEqual(['connecting', 'connected'])
    const frame = decodeFrame(FakeSocket.last!.sent[0])
    expect(frame.type).toBe(0)
    expect(frame.subtype).toBe(0) // step1: "here is my state vector"
    provider.destroy()
    expect(statuses).toEqual(['connecting', 'connected', 'disconnected'])
  })

  it('streams local document updates to the server', () => {
    const doc = new Y.Doc()
    const provider = connect(doc)
    const socket = FakeSocket.last!
    const sentBefore = socket.sent.length

    doc.getMap('elements').set('e1', { id: 'e1' })

    expect(socket.sent).toHaveLength(sentBefore + 1)
    const frame = decodeFrame(socket.sent.at(-1)!)
    expect(frame.type).toBe(0)
    expect(frame.subtype).toBe(2) // update
    provider.destroy()
  })

  it('applies updates from the server without echoing them back', () => {
    const doc = new Y.Doc()
    const provider = connect(doc)
    const socket = FakeSocket.last!
    const sentBefore = socket.sent.length

    const remote = new Y.Doc()
    remote.getMap('elements').set('e1', { id: 'e1' })
    socket.fireMessage(updateFrame(2, Y.encodeStateAsUpdate(remote)))

    expect(doc.getMap('elements').has('e1')).toBe(true)
    expect(socket.sent).toHaveLength(sentBefore) // no echo loop
    provider.destroy()
  })

  it('answers the server step1 with a step2', () => {
    const doc = new Y.Doc()
    const provider = connect(doc)
    const socket = FakeSocket.last!
    const sentBefore = socket.sent.length

    socket.fireMessage(step1Frame(new Y.Doc()))

    expect(socket.sent).toHaveLength(sentBefore + 1)
    const reply = decodeFrame(socket.sent.at(-1)!)
    expect(reply.type).toBe(0)
    expect(reply.subtype).toBe(1) // step2: "here is what you are missing"
    provider.destroy()
  })

  it('relays awareness in both directions without loops', () => {
    const doc = new Y.Doc()
    const provider = connect(doc)
    const socket = FakeSocket.last!

    // Incoming: another browser's presence lands in our awareness map …
    const otherDoc = new Y.Doc()
    const otherAwareness = new awarenessProtocol.Awareness(otherDoc)
    otherAwareness.setLocalState({ name: 'Ada' })
    const incoming = encoding.createEncoder()
    encoding.writeVarUint(incoming, 1)
    encoding.writeVarUint8Array(
      incoming,
      awarenessProtocol.encodeAwarenessUpdate(otherAwareness, [otherDoc.clientID]),
    )
    const sentBefore = socket.sent.length
    socket.fireMessage(encoding.toUint8Array(incoming))

    expect(provider.awareness.states.get(otherDoc.clientID)).toEqual({ name: 'Ada' })
    expect(socket.sent).toHaveLength(sentBefore) // applied, not echoed

    // … and ours goes out when we set it.
    provider.awareness.setLocalState({ name: 'Grace' })
    expect(socket.sent).toHaveLength(sentBefore + 1)
    expect(decodeFrame(socket.sent.at(-1)!).type).toBe(1)
    provider.destroy()
  })

  it('stops sending once the socket is gone', () => {
    const doc = new Y.Doc()
    const statuses: CollabStatus[] = []
    const provider = new CollabProvider({
      url: 'ws://x',
      doc,
      onStatus: (status) => statuses.push(status),
      createSocket: (url) => new FakeSocket(url) as unknown as WebSocket,
    })
    provider.connect()
    const socket = FakeSocket.last!
    socket.fireOpen()
    const sentBefore = socket.sent.length

    socket.fireClose()
    expect(statuses.at(-1)).toBe('disconnected')

    doc.getMap('elements').set('e1', { id: 'e1' }) // must not throw
    expect(socket.sent).toHaveLength(sentBefore)
    provider.destroy()
  })

  it('withdraws its presence when destroyed', () => {
    const doc = new Y.Doc()
    const provider = connect(doc)
    const socket = FakeSocket.last!
    const sentBefore = socket.sent.length

    provider.destroy()

    // One last awareness frame carrying a null state: "I am gone".
    expect(socket.sent).toHaveLength(sentBefore + 1)
    expect(decodeFrame(socket.sent.at(-1)!).type).toBe(1)
    expect(socket.readyState).toBe(3)
  })
})
