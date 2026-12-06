import { describe, expect, it } from 'vitest'
import type { Element } from '../engine/types'
import { createDefaultStyle } from '../engine/types'
import {
  canRedo,
  canUndo,
  COALESCE_MS,
  HISTORY_LIMIT,
  initHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from './history'

function rect(id: string): Element {
  return { id, type: 'rectangle', x: 0, y: 0, w: 10, h: 10, rotation: 0, style: createDefaultStyle() }
}

const a = [rect('a')]
const b = [rect('a'), rect('b')]
const c = [rect('a'), rect('b'), rect('c')]

describe('initHistory', () => {
  it('starts with nothing to undo or redo', () => {
    const state = initHistory(a)
    expect(state.present).toBe(a)
    expect(canUndo(state)).toBe(false)
    expect(canRedo(state)).toBe(false)
  })
})

describe('pushHistory', () => {
  it('stacks snapshots and clears the redo stack', () => {
    let state = initHistory(a)
    state = pushHistory(state, b)
    state = pushHistory(state, c)

    expect(state.past).toEqual([a, b])
    expect(state.present).toBe(c)

    // New action after an undo discards the redo future.
    state = undoHistory(state)
    const d = [rect('d')]
    const pushed = pushHistory(state, d)
    expect(pushed.future).toEqual([])
    expect(pushed.past).toEqual([a, b])
    expect(pushed.present).toBe(d)
  })

  it('ignores a push of the current snapshot', () => {
    const state = initHistory(a)
    expect(pushHistory(state, a)).toBe(state)
  })

  it('bounds the past stack to HISTORY_LIMIT', () => {
    let state = initHistory([rect('start')])
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) {
      state = pushHistory(state, [rect(`r${i}`)])
    }
    expect(state.past.length).toBe(HISTORY_LIMIT)
    expect(canUndo(state)).toBe(true)
  })

  it('merges rapid pushes with the same coalesce key', () => {
    let state = initHistory(a)
    state = pushHistory(state, b, { coalesceKey: 'style', now: 1000 })
    state = pushHistory(state, c, { coalesceKey: 'style', now: 1000 + COALESCE_MS - 1 })

    // One step only: undo lands on the original snapshot.
    expect(state.past).toEqual([a])
    expect(state.present).toBe(c)
    expect(undoHistory(state).present).toBe(a)
  })

  it('does not merge across keys or after the window', () => {
    let state = initHistory(a)
    state = pushHistory(state, b, { coalesceKey: 'style', now: 1000 })
    // Different key.
    state = pushHistory(state, c, { coalesceKey: 'other', now: 1010 })
    expect(state.past).toEqual([a, b])
    // Same key but the window expired.
    state = pushHistory(state, a, { coalesceKey: 'other', now: 1010 + COALESCE_MS })
    expect(state.past).toEqual([a, b, c])
  })
})

describe('undoHistory / redoHistory', () => {
  it('round-trips through past and future', () => {
    let state = initHistory(a)
    state = pushHistory(state, b)
    state = pushHistory(state, c)

    state = undoHistory(state)
    expect(state.present).toBe(b)
    expect(canRedo(state)).toBe(true)

    state = undoHistory(state)
    expect(state.present).toBe(a)

    state = redoHistory(state)
    expect(state.present).toBe(b)
    state = redoHistory(state)
    expect(state.present).toBe(c)
    expect(canRedo(state)).toBe(false)
  })

  it('is a no-op at both ends', () => {
    const start = initHistory(a)
    expect(undoHistory(start)).toBe(start)

    const end = pushHistory(start, b)
    const redone = redoHistory(end)
    expect(redone).toBe(end)
  })

  it('undo then redo restores the exact snapshot arrays', () => {
    let state = initHistory(a)
    state = pushHistory(state, b)
    const undone = undoHistory(state)
    const redone = redoHistory(undone)
    expect(redone.present).toBe(b)
    expect(redone.past).toEqual([a])
  })
})
