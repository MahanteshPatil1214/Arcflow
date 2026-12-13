/**
 * Yjs collaboration client for the Arcflow socket (Phase 7.2).
 *
 * Speaks the y-websocket wire format — `[type][subtype][varint][payload]`,
 * type 0 sync (subtypes 0..2 = step1, step2, update) and type 1 awareness —
 * against `WS /ws/projects/{id}`: asks for the server's state on open,
 * streams local updates as they happen, and applies whatever arrives.
 * Updates applied from the wire carry this instance as their origin and
 * are never echoed back. The socket factory is injectable so tests can
 * drive the protocol without a network.
 */

import * as decoding from 'lib0/decoding'
import * as encoding from 'lib0/encoding'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as syncProtocol from 'y-protocols/sync'
import * as Y from 'yjs'

const MESSAGE_SYNC = 0
const MESSAGE_AWARENESS = 1

export type CollabStatus = 'connecting' | 'connected' | 'disconnected'

export interface CollabProviderOptions {
  url: string
  doc: Y.Doc
  onStatus?: (status: CollabStatus) => void
  /** Socket constructor; tests inject a fake. */
  createSocket?: (url: string) => WebSocket
}

export class CollabProvider {
  readonly doc: Y.Doc
  readonly awareness: awarenessProtocol.Awareness
  private readonly url: string
  private readonly onStatus?: (status: CollabStatus) => void
  private readonly createSocket: (url: string) => WebSocket
  private socket: WebSocket | null = null
  private destroyed = false

  constructor(options: CollabProviderOptions) {
    this.doc = options.doc
    this.url = options.url
    this.onStatus = options.onStatus
    this.createSocket = options.createSocket ?? ((url) => new WebSocket(url))
    this.awareness = new awarenessProtocol.Awareness(this.doc)
    this.doc.on('update', this.handleDocUpdate)
    this.awareness.on('update', this.handleAwarenessUpdate)
  }

  /** Open the socket (idempotent; a no-op after `destroy`). */
  connect(): void {
    if (this.destroyed || this.socket !== null) return
    const socket = this.createSocket(this.url)
    this.socket = socket
    this.setStatus('connecting')
    socket.binaryType = 'arraybuffer'
    socket.onopen = () => {
      if (this.destroyed) return
      this.sendSyncStep1() // handshake first
      this.setStatus('connected') // presence can only go out from here on
    }
    socket.onmessage = (event) => this.handleMessage(event.data)
    socket.onclose = () => {
      if (this.socket !== socket) return
      this.socket = null
      this.setStatus('disconnected')
    }
  }

  /** Close the socket and stop listening to the document. */
  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    // Withdraw our presence while the listener can still send it, so peers
    // drop our cursor at once instead of waiting for the stale timeout.
    if (this.socket !== null && this.socket.readyState === 1) {
      this.awareness.setLocalState(null)
    }
    this.doc.off('update', this.handleDocUpdate)
    this.awareness.off('update', this.handleAwarenessUpdate)
    const socket = this.socket
    this.socket = null
    if (socket !== null) {
      socket.close()
      this.setStatus('disconnected')
    }
    this.awareness.destroy()
  }

  /** Local document edits (from the canvas, via `writeScene`) go out. */
  private readonly handleDocUpdate = (update: Uint8Array, origin: unknown): void => {
    if (origin === this) return // applied from the wire: already relayed
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MESSAGE_SYNC)
    syncProtocol.writeUpdate(encoder, update)
    this.send(encoding.toUint8Array(encoder))
  }

  /** Presence changes go out; ones applied from the wire do not echo. */
  private readonly handleAwarenessUpdate = (
    changes: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ): void => {
    if (origin === this) return
    const changed = [...changes.added, ...changes.updated, ...changes.removed]
    if (changed.length === 0) return
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MESSAGE_AWARENESS)
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed),
    )
    this.send(encoding.toUint8Array(encoder))
  }

  /** Ask the server for everything we are missing (opens the handshake). */
  private sendSyncStep1(): void {
    const encoder = encoding.createEncoder()
    encoding.writeVarUint(encoder, MESSAGE_SYNC)
    syncProtocol.writeSyncStep1(encoder, this.doc)
    this.send(encoding.toUint8Array(encoder))
  }

  private handleMessage(data: unknown): void {
    const bytes = toBytes(data)
    if (bytes === null) return // text frames (welcome, heartbeat) are ignored
    try {
      const decoder = decoding.createDecoder(bytes)
      const type = decoding.readVarUint(decoder)
      if (type === MESSAGE_SYNC) {
        const encoder = encoding.createEncoder()
        encoding.writeVarUint(encoder, MESSAGE_SYNC)
        syncProtocol.readSyncMessage(decoder, encoder, this.doc, this)
        // A reply (step2 for the server's step1) only when one was written.
        if (encoding.length(encoder) > 1) this.send(encoding.toUint8Array(encoder))
      } else if (type === MESSAGE_AWARENESS) {
        awarenessProtocol.applyAwarenessUpdate(
          this.awareness,
          decoding.readVarUint8Array(decoder),
          this,
        )
      }
    } catch {
      // A malformed frame must not take the connection down.
    }
  }

  private send(payload: Uint8Array<ArrayBuffer>): void {
    const socket = this.socket
    // 1 = OPEN; edits made while connecting ride the initial sync instead.
    if (socket === null || socket.readyState !== 1) return
    socket.send(payload)
  }

  private setStatus(status: CollabStatus): void {
    this.onStatus?.(status)
  }
}

function toBytes(data: unknown): Uint8Array | null {
  if (data instanceof ArrayBuffer) return new Uint8Array(data)
  if (data instanceof Uint8Array) return data
  return null
}
