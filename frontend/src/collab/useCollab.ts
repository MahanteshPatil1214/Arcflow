/**
 * Binds the editor to a project's collaboration document (Phase 7.2) and
 * to the room's presence channel (Phase 7.3).
 *
 * Owns the Yjs document and its socket: local scene changes are written
 * in with `write`, a scene arriving from another browser is handed to
 * `onScene` exactly once per content change, and this browser's identity
 * and pointer are published over awareness so peers can draw our cursor.
 * Without a stored token there is no socket, `write` and `setCursor` are
 * no-ops — the editor then simply works alone.
 */

import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { Awareness } from 'y-protocols/awareness'
import * as Y from 'yjs'
import { getToken } from '../api/tokenStore'
import type { Element, Point } from '../engine/types'
import { CollabProvider } from './provider'
import { readPeers, samePeers, type Peer, type PresenceUser } from './presence'
import { readScene, sameScene, writeScene } from './scene'
import { collabUrl } from './url'

/** Pointer moves are reported at most this often, in milliseconds. */
const CURSOR_THROTTLE_MS = 40

export interface UseCollabOptions {
  /** The project whose room to join; undefined skips the socket. */
  projectId: string | undefined
  /** Who we are, published so peers can label our cursor. */
  user: PresenceUser | null
  /** A scene that arrived from another browser. */
  onScene: (elements: Element[]) => void
  /** The peer list changed: someone joined, left or moved their pointer. */
  onPeers?: (peers: Peer[]) => void
}

export interface Collab {
  /** Write a local scene change into the shared document. */
  write: (elements: Element[]) => void
  /** Publish this browser's pointer, or null when it leaves the canvas. */
  setCursor: (point: Point | null) => void
}

export function useCollab(options: UseCollabOptions): Collab {
  const { projectId, user, onScene, onPeers } = options
  const awarenessRef = useRef<Awareness | null>(null)
  const docRef = useRef<Y.Doc | null>(null)
  /** The scene the document and the canvas are believed to agree on. */
  const lastRef = useRef<Element[]>([])
  /** The peer list last handed to React, to skip no-op updates. */
  const peersRef = useRef<Peer[] | null>(null)
  const lastCursorAt = useRef(0)
  const userRef = useRef(user)
  const sceneCallback = useRef(onScene)
  const peersCallback = useRef(onPeers)

  useEffect(() => {
    userRef.current = user
  }, [user])
  useEffect(() => {
    sceneCallback.current = onScene
  }, [onScene])
  useEffect(() => {
    peersCallback.current = onPeers
  }, [onPeers])

  useEffect(() => {
    if (!projectId) return
    const token = getToken()
    if (!token) return // signed out: the editor works alone

    const doc = new Y.Doc()
    // Filled in straight after construction; `onStatus` cannot fire before.
    let awareness: Awareness | null = null
    const publishIdentity = () => {
      const target = awareness
      const identity = userRef.current
      if (target === null || identity === null) return
      const local = target.getLocalState()
      target.setLocalState({ ...(local ?? {}), user: identity })
    }
    const provider = new CollabProvider({
      url: collabUrl(projectId, token),
      doc,
      // Awareness set while the socket was still opening is dropped by the
      // provider, so say who we are again the moment the link is up.
      onStatus: (status) => {
        if (status === 'connected') publishIdentity()
      },
    })
    awareness = provider.awareness
    const handleScene = () => {
      const next = readScene(doc)
      if (sameScene(next, lastRef.current)) return
      lastRef.current = next
      sceneCallback.current(next)
    }
    const handleAwareness = () => {
      const next = readPeers(provider.awareness)
      const previous = peersRef.current
      if (previous !== null && samePeers(previous, next)) return
      peersRef.current = next
      peersCallback.current?.(next)
    }

    doc.on('update', handleScene)
    provider.awareness.on('update', handleAwareness)
    provider.connect()
    awarenessRef.current = provider.awareness
    docRef.current = doc

    return () => {
      doc.off('update', handleScene)
      provider.awareness.off('update', handleAwareness)
      provider.destroy()
      doc.destroy()
      awarenessRef.current = null
      docRef.current = null
      peersRef.current = null
    }
  }, [projectId])

  // The account can resolve after the socket opened: publish it when it does.
  useEffect(() => {
    const awareness = awarenessRef.current
    if (awareness === null || user === null) return
    const local = awareness.getLocalState()
    if (local?.user === user) return
    awareness.setLocalState({ ...(local ?? {}), user })
  }, [user])

  const write = useCallback((elements: Element[]) => {
    const doc = docRef.current
    if (!doc) return
    lastRef.current = elements
    writeScene(doc, elements)
  }, [])

  const setCursor = useCallback((point: Point | null) => {
    const awareness = awarenessRef.current
    if (awareness === null) return
    const now = Date.now()
    // Leaving the canvas is always worth sending; moves are rate limited.
    if (point !== null && now - lastCursorAt.current < CURSOR_THROTTLE_MS) return
    lastCursorAt.current = now
    const local = awareness.getLocalState()
    awareness.setLocalState({ ...(local ?? {}), cursor: point })
  }, [])

  return useMemo(() => ({ write, setCursor }), [write, setCursor])
}
