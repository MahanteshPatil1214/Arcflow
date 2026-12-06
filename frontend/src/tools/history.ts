import type { Element } from '../engine/types'

/**
 * Snapshot undo/redo history (Phase 2.5): a bounded stack of element
 * arrays. Snapshots are safe because every element update is immutable.
 */

export interface HistoryState {
  /** Older snapshots; the last one is what undo restores. */
  past: Element[][]
  /** The live elements array. */
  present: Element[]
  /** Undone snapshots; the first one is what redo restores. */
  future: Element[][]
  /** Coalesce key of the last push (rapid same-target edits merge). */
  coalesceKey?: string
  /** Timestamp of the last push, for the coalescing window. */
  lastPushAt?: number
}

/** Maximum snapshots kept in the past stack. */
export const HISTORY_LIMIT = 100
/** Rapid pushes with the same key within this window merge into one step. */
export const COALESCE_MS = 400

export interface PushOptions {
  /**
   * Consecutive pushes sharing this key within `COALESCE_MS` replace the
   * present instead of stacking (used by the style panel's sliders).
   */
  coalesceKey?: string
  now?: number
}

export function initHistory(elements: Element[]): HistoryState {
  return { past: [], present: elements, future: [] }
}

/** Record a committed change; a new action clears the redo stack. */
export function pushHistory(
  state: HistoryState,
  elements: Element[],
  options: PushOptions = {},
): HistoryState {
  if (state.present === elements) return state
  const { coalesceKey, now = Date.now() } = options

  const merges =
    coalesceKey !== undefined &&
    coalesceKey === state.coalesceKey &&
    state.lastPushAt !== undefined &&
    now - state.lastPushAt < COALESCE_MS
  if (merges) {
    return { ...state, present: elements, lastPushAt: now }
  }

  const past = [...state.past, state.present]
  return {
    past: past.length > HISTORY_LIMIT ? past.slice(past.length - HISTORY_LIMIT) : past,
    present: elements,
    future: [],
    coalesceKey,
    lastPushAt: now,
  }
}

/** Step back one snapshot; returns the same state at the beginning. */
export function undoHistory(state: HistoryState): HistoryState {
  if (state.past.length === 0) return state
  return {
    past: state.past.slice(0, -1),
    present: state.past[state.past.length - 1],
    future: [state.present, ...state.future],
  }
}

/** Step forward one snapshot; returns the same state at the end. */
export function redoHistory(state: HistoryState): HistoryState {
  if (state.future.length === 0) return state
  return {
    past: [...state.past, state.present],
    present: state.future[0],
    future: state.future.slice(1),
  }
}

export function canUndo(state: HistoryState): boolean {
  return state.past.length > 0
}

export function canRedo(state: HistoryState): boolean {
  return state.future.length > 0
}
