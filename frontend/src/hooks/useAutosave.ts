/**
 * Debounced autosave for the editor.
 *
 * The canvas reports committed element changes; this hook batches them and
 * PATCHes the scene to `PUT`-like `PATCH /projects/{id}` after a quiet period.
 * Changes made while a save is in flight are kept and saved in the next
 * round, so the server always converges on what the user sees.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { updateScene } from '../api/projects'
import type { Element, Scene } from '../engine/types'

/** Quiet time before a queued change is written to the server. */
export const AUTOSAVE_DELAY_MS = 800

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error'

export interface Autosave {
  /** Current state of the save indicator. */
  status: SaveStatus
  /** Queue the latest committed elements (the canvas's onElementsChange). */
  queue: (elements: Element[]) => void
  /** Send a failed save again (used by the indicator's retry button). */
  retry: () => void
}

export function useAutosave(projectId: string): Autosave {
  const [status, setStatus] = useState<SaveStatus>('saved')
  // The scene waiting to be written; null means there is nothing to save.
  const pendingRef = useRef<Scene | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inFlightRef = useRef(false)
  // Timers (and unmount flushes) must call the latest `save`; a ref keeps
  // the closures fresh without re-creating callbacks each render.
  const saveRef = useRef<() => Promise<void>>(async () => {})

  const save = useCallback(async (): Promise<void> => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    const scene = pendingRef.current
    if (scene === null || inFlightRef.current) return

    pendingRef.current = null
    inFlightRef.current = true
    setStatus('saving')
    try {
      await updateScene(projectId, scene)
      if (pendingRef.current !== null) {
        // Newer changes arrived mid-save: schedule the next round.
        setStatus('dirty')
        if (timerRef.current !== null) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(() => void saveRef.current(), AUTOSAVE_DELAY_MS)
      } else {
        setStatus('saved')
      }
    } catch {
      // Keep whatever is queued so a retry (or the next edit) sends it.
      if (pendingRef.current === null) pendingRef.current = scene
      setStatus('error')
    } finally {
      inFlightRef.current = false
    }
  }, [projectId])

  useEffect(() => {
    saveRef.current = save
  }, [save])

  const queue = useCallback((elements: Element[]) => {
    pendingRef.current = { elements }
    setStatus((current) => (current === 'saving' ? current : 'dirty'))
    if (timerRef.current !== null) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => void saveRef.current(), AUTOSAVE_DELAY_MS)
  }, [])

  const retry = useCallback(() => {
    void saveRef.current()
  }, [])

  // Leave nothing unwritten: flush pending work when the editor unmounts
  // (navigation away). setState after unmount is a no-op in React 18+.
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current)
      if (pendingRef.current !== null) void saveRef.current()
    }
  }, [])

  return { status, queue, retry }
}
