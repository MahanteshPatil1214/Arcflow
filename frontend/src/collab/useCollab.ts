/**
 * Binds the editor to a project's collaboration document (Phase 7.2).
 *
 * Owns the Yjs document and its socket: local scene changes are written
 * in with `write`, and a scene arriving from another browser is handed
 * to `onRemote` exactly once per content change. Without a stored token
 * there is no socket and `write` is a no-op — the editor then simply
 * works alone.
 */

import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as Y from 'yjs'
import { getToken } from '../api/tokenStore'
import type { Element } from '../engine/types'
import { CollabProvider } from './provider'
import { readScene, sameScene, writeScene } from './scene'
import { collabUrl } from './url'

export interface Collab {
  /** Write a local scene change into the shared document. */
  write: (elements: Element[]) => void
}

export function useCollab(
  projectId: string | undefined,
  onRemote: (elements: Element[]) => void,
): Collab {
  const docRef = useRef<Y.Doc | null>(null)
  /** The scene the document and the canvas are believed to agree on. */
  const lastRef = useRef<Element[]>([])
  const onRemoteRef = useRef(onRemote)

  useEffect(() => {
    onRemoteRef.current = onRemote
  }, [onRemote])

  useEffect(() => {
    if (!projectId) return
    const token = getToken()
    if (!token) return // signed out: the editor works alone

    const doc = new Y.Doc()
    const provider = new CollabProvider({ url: collabUrl(projectId, token), doc })
    const handleUpdate = () => {
      const next = readScene(doc)
      if (sameScene(next, lastRef.current)) return
      lastRef.current = next
      onRemoteRef.current(next)
    }
    doc.on('update', handleUpdate)
    provider.connect()
    docRef.current = doc

    return () => {
      doc.off('update', handleUpdate)
      provider.destroy()
      doc.destroy()
      docRef.current = null
    }
  }, [projectId])

  const write = useCallback((elements: Element[]) => {
    const doc = docRef.current
    if (!doc) return
    lastRef.current = elements
    writeScene(doc, elements)
  }, [])

  return useMemo(() => ({ write }), [write])
}
