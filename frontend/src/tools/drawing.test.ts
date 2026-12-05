import { describe, expect, it } from 'vitest'
import type { Element, FreehandElement } from '../engine/types'
import { commitDraft, createDraft, updateDraft } from './drawing'

function asFreehand(element: Element | null): FreehandElement {
  if (!element || element.type !== 'freehand') throw new Error('expected a freehand element')
  return element
}

describe('createDraft', () => {
  it('creates zero-length line and arrow drafts', () => {
    const line = createDraft('line', { x: 10, y: 20 })
    expect(line).toMatchObject({
      type: 'line',
      from: { x: 10, y: 20 },
      to: { x: 10, y: 20 },
      x: 10,
      y: 20,
      w: 0,
      h: 0,
      rotation: 0,
    })
    expect(createDraft('arrow', { x: 10, y: 20 })?.type).toBe('arrow')
  })

  it('creates a single-point freehand draft', () => {
    const draft = asFreehand(createDraft('freehand', { x: 5, y: 5 }))
    expect(draft.points).toEqual([{ x: 5, y: 5 }])
    expect(draft.id).toBeTruthy()
  })

  it('creates nothing for the select tool', () => {
    expect(createDraft('select', { x: 0, y: 0 })).toBeNull()
  })
})

describe('updateDraft', () => {
  it('moves the endpoint and recomputes bounds', () => {
    const draft = createDraft('line', { x: 10, y: 10 })
    const updated = updateDraft(draft, { x: 40, y: 70 })
    expect(updated).toMatchObject({
      from: { x: 10, y: 10 },
      to: { x: 40, y: 70 },
      x: 10,
      y: 10,
      w: 30,
      h: 60,
    })
  })

  it('grows freehand points and ignores sub-unit moves', () => {
    let draft = asFreehand(createDraft('freehand', { x: 0, y: 0 }))
    draft = asFreehand(updateDraft(draft, { x: 10, y: 10 }))
    expect(draft.points).toHaveLength(2)

    draft = asFreehand(updateDraft(draft, { x: 10.2, y: 10.4 }))
    expect(draft.points).toHaveLength(2)

    draft = asFreehand(updateDraft(draft, { x: 0, y: 20 }))
    expect(draft.points).toHaveLength(3)
    expect(draft).toMatchObject({ x: 0, y: 0, w: 10, h: 20 })
  })

  it('returns null for a null draft', () => {
    expect(updateDraft(null, { x: 1, y: 1 })).toBeNull()
  })
})

describe('commitDraft', () => {
  it('discards a degenerate line drag', () => {
    expect(commitDraft(createDraft('line', { x: 5, y: 5 }))).toBeNull()
  })

  it('keeps a real line drag', () => {
    const draft = updateDraft(createDraft('arrow', { x: 0, y: 0 }), { x: 30, y: 40 })
    expect(commitDraft(draft)).not.toBeNull()
  })

  it('keeps a freehand stroke and discards a dot', () => {
    const stroke = updateDraft(createDraft('freehand', { x: 0, y: 0 }), { x: 20, y: 0 })
    expect(commitDraft(stroke)).not.toBeNull()

    expect(commitDraft(createDraft('freehand', { x: 0, y: 0 }))).toBeNull()
  })

  it('discards a freehand stroke shorter than the minimum', () => {
    const dot = updateDraft(createDraft('freehand', { x: 0, y: 0 }), { x: 1, y: 0 })
    expect(commitDraft(dot)).toBeNull()
  })
})
