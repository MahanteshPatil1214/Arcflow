import { describe, expect, it } from 'vitest'
import type { Element, RectangleElement } from '../engine/types'
import { createDefaultStyle } from '../engine/types'
import { bringToFront, moveBackward, moveForward, sendToBack } from './zorder'

function rect(id: string): RectangleElement {
  return { id, type: 'rectangle', x: 0, y: 0, w: 1, h: 1, rotation: 0, style: createDefaultStyle() }
}

function ids(elements: Element[]): string[] {
  return elements.map((element) => element.id)
}

const a = rect('a')
const b = rect('b')
const c = rect('c')
const d = rect('d')

describe('bringToFront / sendToBack', () => {
  it('moves the selection to the top keeping relative order', () => {
    const elements = [a, b, c, d]
    expect(ids(bringToFront(elements, ['a', 'c']))).toEqual(['b', 'd', 'a', 'c'])
    expect(bringToFront(elements, ['a', 'c'])[2]).toBe(a)
    expect(bringToFront(elements, ['a', 'c'])[3]).toBe(c)
  })

  it('moves the selection to the bottom keeping relative order', () => {
    const elements = [a, b, c, d]
    expect(ids(sendToBack(elements, ['b', 'd']))).toEqual(['b', 'd', 'a', 'c'])
  })

  it('returns the input when nothing would change', () => {
    const elements = [a, b, c]
    expect(bringToFront(elements, ['c'])).toBe(elements)
    expect(bringToFront(elements, ['a', 'b', 'c'])).toBe(elements)
    expect(sendToBack(elements, ['a'])).toBe(elements)
    expect(bringToFront(elements, [])).toBe(elements)
    expect(sendToBack(elements, [])).toBe(elements)
  })
})

describe('moveForward / moveBackward', () => {
  it('moves selection one layer up past unselected elements', () => {
    expect(ids(moveForward([a, b, c], ['a']))).toEqual(['b', 'a', 'c'])
    expect(ids(moveForward([a, b, c], ['a', 'b']))).toEqual(['c', 'a', 'b'])
    // Already on top: unchanged identity.
    const elements = [a, b, c]
    expect(moveForward(elements, ['c'])).toBe(elements)
  })

  it('moves selection one layer down past unselected elements', () => {
    expect(ids(moveBackward([a, b, c], ['c']))).toEqual(['a', 'c', 'b'])
    expect(ids(moveBackward([a, b, c], ['b', 'c']))).toEqual(['b', 'c', 'a'])
    const elements = [a, b, c]
    expect(moveBackward(elements, ['a'])).toBe(elements)
  })

  it('is a no-op for an empty selection', () => {
    const elements = [a, b]
    expect(moveForward(elements, [])).toBe(elements)
    expect(moveBackward(elements, [])).toBe(elements)
  })

  it('forward then backward restores the original order', () => {
    const elements = [a, b, c, d]
    const moved = moveForward(elements, ['a', 'c'])
    expect(ids(moved)).toEqual(['b', 'a', 'd', 'c'])
    expect(ids(moveBackward(moved, ['a', 'c']))).toEqual(ids(elements))
  })
})
