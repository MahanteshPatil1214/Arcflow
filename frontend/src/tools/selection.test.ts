import { describe, expect, it } from 'vitest'
import type { Element } from '../engine/types'
import { createDefaultStyle } from '../engine/types'
import {
  expandGroups,
  groupElements,
  idsInBox,
  moveElements,
  normalizeBox,
  selectionAfterElementClick,
  selectionAfterEmptyClick,
  unionSelection,
  ungroupElements,
} from './selection'

function rect(id: string, x: number, y: number, w = 50, h = 30): Element {
  return { id, type: 'rectangle', x, y, w, h, rotation: 0, style: createDefaultStyle() }
}

function line(id: string): Element {
  return {
    id,
    type: 'line',
    x: 0,
    y: 0,
    w: 100,
    h: 50,
    rotation: 0,
    style: createDefaultStyle(),
    from: { x: 0, y: 0 },
    to: { x: 100, y: 50 },
  }
}

describe('normalizeBox', () => {
  it('normalises corners in any drag direction', () => {
    expect(normalizeBox({ x: 10, y: 40 }, { x: 0, y: 10 })).toEqual({
      x: 0,
      y: 10,
      w: 10,
      h: 30,
    })
    expect(normalizeBox({ x: 0, y: 10 }, { x: 10, y: 40 })).toEqual({
      x: 0,
      y: 10,
      w: 10,
      h: 30,
    })
  })
})

describe('selectionAfterElementClick', () => {
  it('replaces the selection on a plain click', () => {
    expect(selectionAfterElementClick(['a', 'b'], ['c'], false)).toEqual(['c'])
  })

  it('keeps the selection when clicking the only selected element', () => {
    const current = ['a']
    expect(selectionAfterElementClick(current, ['a'], false)).toBe(current)
  })

  it('keeps a multi-selection for the press that will drag it', () => {
    const current = ['a', 'b']
    expect(selectionAfterElementClick(current, ['a'], false)).toBe(current)
  })

  it('adds and removes with Shift', () => {
    expect(selectionAfterElementClick(['a'], ['b'], true)).toEqual(['a', 'b'])
    expect(selectionAfterElementClick(['a', 'b'], ['a'], true)).toEqual(['b'])
  })

  it('toggles a whole group at once', () => {
    expect(selectionAfterElementClick([], ['a', 'b'], true)).toEqual(['a', 'b'])
    expect(selectionAfterElementClick(['a', 'b'], ['a', 'b'], true)).toEqual([])
    expect(selectionAfterElementClick(['x'], ['a', 'b'], true)).toEqual(['x', 'a', 'b'])
  })

  it('selects a single element when Shift introduces it', () => {
    expect(selectionAfterElementClick([], ['a'], true)).toEqual(['a'])
  })
})

describe('selectionAfterEmptyClick', () => {
  it('clears on a plain click and keeps with Shift', () => {
    expect(selectionAfterEmptyClick(['a'], false)).toEqual([])
    expect(selectionAfterEmptyClick(['a'], true)).toEqual(['a'])
  })
})

describe('unionSelection', () => {
  it('unions without duplicates, keeping order', () => {
    expect(unionSelection(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c'])
  })
})

describe('idsInBox', () => {
  const elements = [rect('a', 0, 0), rect('b', 200, 200), line('flat')]

  it('selects only intersecting elements', () => {
    expect(idsInBox(elements, { x: -10, y: -10, w: 100, h: 100 })).toEqual(['a', 'flat'])
    expect(idsInBox(elements, { x: 190, y: 190, w: 100, h: 100 })).toEqual(['b'])
    expect(idsInBox(elements, { x: -1000, y: -1000, w: 3000, h: 3000 })).toEqual([
      'a',
      'b',
      'flat',
    ])
  })

  it('includes flat elements (zero-height bounding boxes)', () => {
    // `flat` spans (0,0) → (100,50) but has h = 50 here; use a zero-height one.
    const flat: Element = { ...line('h'), h: 0 }
    expect(idsInBox([flat], { x: 40, y: 0, w: 20, h: 10 })).toEqual(['h'])
  })

  it('counts border touches as intersecting', () => {
    // Box starts exactly at a's right edge → still a hit (inclusive test).
    expect(idsInBox([rect('a', 0, 0)], { x: 50, y: 0, w: 10, h: 10 })).toEqual(['a'])
  })
})

describe('moveElements', () => {
  it('moves only the selected elements', () => {
    const elements = [rect('a', 0, 0), rect('b', 100, 100)]
    const moved = moveElements(elements, ['b'], { x: 5, y: -5 })

    expect(moved[0]).toBe(elements[0])
    expect(moved[1]).toMatchObject({ x: 105, y: 95 })
  })

  it('returns the same array for a zero delta', () => {
    const elements = [rect('a', 0, 0)]
    expect(moveElements(elements, ['a'], { x: 0, y: 0 })).toBe(elements)
  })

  it('moves line endpoints with the bounding box', () => {
    const moved = moveElements([line('l')], ['l'], { x: 10, y: 20 })
    expect(moved[0]).toMatchObject({
      x: 10,
      y: 20,
      w: 100,
      h: 50,
      from: { x: 10, y: 20 },
      to: { x: 110, y: 70 },
    })
  })

  it('moves freehand points with the bounding box', () => {
    const freehand: Element = {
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
    const moved = moveElements([freehand], ['f'], { x: -3, y: 7 })
    expect(moved[0]).toMatchObject({
      x: -3,
      y: 7,
      points: [
        { x: -3, y: 7 },
        { x: 7, y: 17 },
      ],
    })
  })
})

describe('expandGroups', () => {
  const elements = [
    { ...rect('a', 0, 0), groupId: 'g1' },
    { ...rect('b', 100, 0), groupId: 'g1' },
    rect('c', 200, 0),
    { ...rect('d', 300, 0), groupId: 'g2' },
  ]

  it('expands to all group members in document order', () => {
    expect(expandGroups(elements, ['b'])).toEqual(['a', 'b'])
    expect(expandGroups(elements, ['a', 'c'])).toEqual(['a', 'b', 'c'])
  })

  it('returns the input ids untouched when nothing is grouped', () => {
    const ids = ['c']
    expect(expandGroups(elements, ids)).toBe(ids)
  })
})

describe('groupElements / ungroupElements', () => {
  it('assigns one shared group id to the selection', () => {
    const elements = [rect('a', 0, 0), rect('b', 100, 0), rect('c', 200, 0)]
    const grouped = groupElements(elements, ['a', 'b'])

    expect(grouped[0].groupId).toBeDefined()
    expect(grouped[0].groupId).toBe(grouped[1].groupId)
    expect(grouped[2].groupId).toBeUndefined()
    expect(elements[0].groupId).toBeUndefined() // input never mutated
  })

  it('needs at least two elements', () => {
    const elements = [rect('a', 0, 0)]
    expect(groupElements(elements, ['a'])).toBe(elements)
    expect(groupElements(elements, [])).toBe(elements)
  })

  it('clears group ids on the selection only', () => {
    const elements = [
      { ...rect('a', 0, 0), groupId: 'g1' },
      { ...rect('b', 100, 0), groupId: 'g1' },
      { ...rect('c', 200, 0), groupId: 'g2' },
    ]
    const next = ungroupElements(elements, ['a', 'b'])

    expect(next[0].groupId).toBeUndefined()
    expect(next[1].groupId).toBeUndefined()
    expect(next[2].groupId).toBe('g2')
    expect(elements[0].groupId).toBe('g1') // input never mutated
  })

  it('returns the input when nothing is grouped', () => {
    const elements = [rect('a', 0, 0)]
    expect(ungroupElements(elements, ['a'])).toBe(elements)
    expect(ungroupElements(elements, [])).toBe(elements)
  })
})
