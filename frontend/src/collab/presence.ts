/**
 * Who else is in the room (Phase 7.3).
 *
 * Each browser publishes its identity and pointer over the awareness
 * channel that already rides the collaboration socket, so every other
 * browser can draw that person's cursor and list them as an avatar.
 *
 * Awareness state arrives from the network unvalidated, so everything
 * read back out of it is checked field by field: a peer that sends
 * rubbish is dropped rather than crashing the overlay. Peers are sorted
 * by user id so the list keeps a stable order and does not churn React
 * state on every update.
 */

import type { Awareness } from 'y-protocols/awareness'
import type { Point, RemoteCursor } from '../engine/types'

export interface PresenceUser {
  id: string
  /** What the label under the cursor says. */
  name: string
  /** Stable per-user colour, so everyone agrees on who is who. */
  color: string
}

export interface Peer {
  user: PresenceUser
  /** World-space pointer, or null while the peer is off the canvas. */
  cursor: Point | null
}

/** Distinct, readable hues; the id picks one deterministically. */
const PALETTE = [
  '#2563eb',
  '#db2777',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#dc2626',
  '#4f46e5',
]

/** The colour for a user id — the same answer on every browser. */
export function colorFor(id: string): string {
  let hash = 0
  for (let index = 0; index < id.length; index++) {
    hash = (hash * 31 + id.charCodeAt(index)) | 0
  }
  return PALETTE[Math.abs(hash) % PALETTE.length]
}

export interface IdentitySource {
  id: string
  email?: string | null
  full_name?: string | null
}

/** Our own presence, built from the signed-in account. */
export function presenceFor(identity: IdentitySource): PresenceUser {
  const id = typeof identity.id === 'string' ? identity.id : ''
  const email = typeof identity.email === 'string' ? identity.email : ''
  const fullName = typeof identity.full_name === 'string' ? identity.full_name : ''
  const name = fullName.trim() || email.split('@')[0] || email || 'Anonymous'
  return { id, name, color: colorFor(id) }
}

/** Everyone else in the room, oldest id first. */
export function readPeers(awareness: Awareness): Peer[] {
  const peers: Peer[] = []
  for (const [clientId, state] of awareness.getStates()) {
    if (clientId === awareness.clientID) continue
    const user = readUser(state)
    if (user === null) continue
    peers.push({ user, cursor: readCursor(state) })
  }
  return peers.sort((left, right) => left.user.id.localeCompare(right.user.id))
}

/** True when two peer lists would render identically. */
export function samePeers(left: Peer[], right: Peer[]): boolean {
  return (
    left.length === right.length &&
    left.every((peer, index) => {
      const other = right[index]
      return (
        peer.user.id === other.user.id &&
        peer.user.name === other.user.name &&
        peer.user.color === other.user.color &&
        peer.cursor?.x === other.cursor?.x &&
        peer.cursor?.y === other.cursor?.y
      )
    })
  )
}

/** The peers that currently have a pointer on the canvas. */
export function cursorsOf(peers: Peer[]): RemoteCursor[] {
  return peers.flatMap((peer) =>
    peer.cursor === null ? [] : [{ ...peer.user, x: peer.cursor.x, y: peer.cursor.y }],
  )
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null
}

function readUser(state: unknown): PresenceUser | null {
  const user = asRecord(asRecord(state)?.user)
  if (typeof user?.id !== 'string' || typeof user.name !== 'string') return null
  const color = typeof user.color === 'string' ? user.color : colorFor(user.id)
  return { id: user.id, name: user.name, color }
}

function readCursor(state: unknown): Point | null {
  const cursor = asRecord(asRecord(state)?.cursor)
  if (typeof cursor?.x !== 'number' || typeof cursor.y !== 'number') return null
  if (!Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) return null
  return { x: cursor.x, y: cursor.y }
}
