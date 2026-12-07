import { describe, expect, it } from 'vitest'
import type { ArrowElement, FreehandElement, RectangleElement } from '../engine/types'
import { createDefaultStyle } from '../engine/types'
import { cloneElements, PASTE_OFFSET } from './clipboard'

function rect(id: string, x = 0, y = 0): RectangleElement {
  return { id, type: 'rectangle', x, y, w: 10, h: 10, rotation: 0, style: createDefaultStyle() }
}

function arrow(overrides: Partial<ArrowElement> = {}): ArrowElement {
  return {
    id: 'arr',
    type: 'arrow',
    x: 0,
    y: 0,
    w: 100,
    h: 50,
    rotation: 0,
    style: createDefaultStyle(),
    from: { x: 0, y: 0 },
    to: { x: 100, y: 50 },
    ...overrides,
  }
}

describe('cloneElements', () => {
  it('assigns fresh ids and applies the offset', () => {
    const [copy] = cloneElements([rect('a', 5, 6)], { x: 10, y: 10 })
    expect(copy.id).not.toBe('a')
    expect(copy).toMatchObject({ x: 15, y: 16, w: 10, h: 10 })
  })

  it('uses a one-grid-step offset by default', () => {
    const [copy] = cloneElements([rect('a')], { x: PASTE_OFFSET, y: PASTE_OFFSET })
    expect(copy).toMatchObject({ x: 10, y: 10 })
  })

  it('gives a copied group a new shared group id', () => {
    const a = { ...rect('a'), groupId: 'g1' }
    const b = { ...rect('b', 20), groupId: 'g1' }
    const copies = cloneElements([a, b], { x: 0, y: 0 })

    expect(copies[0].groupId).toBeDefined()
    expect(copies[0].groupId).toBe(copies[1].groupId)
    expect(copies[0].groupId).not.toBe('g1')
    expect(copies[0].id).not.toBe('a')
    expect(copies[1].id).not.toBe('b')
  })

  it('remaps connector bindings inside the copy', () => {
    const box = rect('box')
    const link = arrow({ id: 'link', fromId: 'box', toId: 'box' })
    const [boxCopy, linkCopy] = cloneElements([box, link], { x: 10, y: 10 }) as [
      RectangleElement,
      ArrowElement,
    ]

    expect(linkCopy.fromId).toBe(boxCopy.id)
    expect(linkCopy.toId).toBe(boxCopy.id)
    // Geometry moved with the offset.
    expect(linkCopy.from).toEqual({ x: 10, y: 10 })
    expect(linkCopy.to).toEqual({ x: 110, y: 60 })
    expect(linkCopy.x).toBe(10)
  })

  it('keeps bindings to elements outside the copy', () => {
    const link = cloneElements([arrow({ fromId: 'outside' })], { x: 10, y: 10 })[0]
    expect(link.type === 'arrow' && link.fromId).toBe('outside')
  })

  it('offsets freehand points', () => {
    const stroke: FreehandElement = {
      id: 'f',
      type: 'freehand',
      x: 0,
      y: 0,
      w: 10,
      h: 10,
      rotation: 0,
      style: createDefaultStyle(),
      points: [
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ],
    }
    const [copy] = cloneElements([stroke], { x: 5, y: -5 }) as [FreehandElement]
    expect(copy.points).toEqual([
      { x: 5, y: -5 },
      { x: 15, y: 5 },
    ])
    expect(copy.id).not.toBe('f')
  })

  it('returns copies, never aliases the input elements', () => {
    const original = rect('a')
    const [copy] = cloneElements([original], { x: 0, y: 0 })
    expect(copy).not.toBe(original)
    expect(copy.style).not.toBe(original.style)
  })

  it('clones an empty list to an empty list', () => {
    expect(cloneElements([], { x: 1, y: 1 })).toEqual([])
  })
})
