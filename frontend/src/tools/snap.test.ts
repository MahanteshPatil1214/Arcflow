import { describe, expect, it } from 'vitest'
import { GRID_SIZE, snapMoveDelta, snapPoint, snapValue } from './snap'
import type { Element } from '../engine/types'
import { createDefaultStyle } from '../engine/types'

function rect(x: number, y: number): Element {
  return {
    id: 'r',
    type: 'rectangle',
    x,
    y,
    w: 40,
    h: 30,
    rotation: 0,
    style: createDefaultStyle(),
  }
}

describe('snapValue / snapPoint', () => {
  it('rounds to the nearest grid line', () => {
    expect(snapValue(0)).toBe(0)
    expect(snapValue(4)).toBe(0)
    expect(snapValue(5)).toBe(10) // Math.round rounds .5 up
    expect(snapValue(14)).toBe(10)
    expect(snapValue(16)).toBe(20)
    expect(snapValue(-6)).toBe(-10)
    expect(snapValue(-14)).toBe(-10)
  })

  it('respects a custom grid', () => {
    expect(snapValue(11, 8)).toBe(8) // 11/8 = 1.375 -> 1
    expect(snapValue(13, 8)).toBe(16) // 13/8 = 1.625 -> 2
    expect(snapPoint({ x: 3, y: 27 }, 10)).toEqual({ x: 0, y: 30 })
  })

  it('uses GRID_SIZE by default', () => {
    expect(GRID_SIZE).toBe(10)
    expect(snapPoint({ x: 13, y: 17 })).toEqual({ x: 10, y: 20 })
  })
})

describe('snapMoveDelta', () => {
  it('returns the delta unchanged without a primary element', () => {
    expect(snapMoveDelta(undefined, { x: 3, y: 7 })).toEqual({ x: 3, y: 7 })
  })

  it('lands the primary element on the grid', () => {
    // Element at (3,7) moved by (11,11) -> target (14,18) -> snapped (10,20).
    expect(snapMoveDelta(rect(3, 7), { x: 11, y: 11 })).toEqual({ x: 7, y: 13 })
  })

  it('keeps elements that are already on the grid stable', () => {
    expect(snapMoveDelta(rect(10, 20), { x: 10, y: 0 })).toEqual({ x: 10, y: 0 })
  })
})
