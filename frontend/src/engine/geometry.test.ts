import { describe, expect, it } from 'vitest'
import { boundsOf, distanceToSegment, pathLength } from './geometry'

describe('boundsOf', () => {
  it('spans all points', () => {
    expect(
      boundsOf([
        { x: 10, y: 30 },
        { x: -5, y: 5 },
        { x: 20, y: 12 },
      ]),
    ).toEqual({ x: -5, y: 5, w: 25, h: 25 })
  })

  it('handles a single point and an empty list', () => {
    expect(boundsOf([{ x: 7, y: 9 }])).toEqual({ x: 7, y: 9, w: 0, h: 0 })
    expect(boundsOf([])).toEqual({ x: 0, y: 0, w: 0, h: 0 })
  })
})

describe('distanceToSegment', () => {
  const a = { x: 0, y: 0 }
  const b = { x: 100, y: 0 }

  it('measures perpendicular distance inside the segment', () => {
    expect(distanceToSegment({ x: 50, y: 30 }, a, b)).toBeCloseTo(30)
  })

  it('clamps to the endpoints beyond the segment', () => {
    expect(distanceToSegment({ x: -20, y: 0 }, a, b)).toBeCloseTo(20)
    expect(distanceToSegment({ x: 130, y: 40 }, a, b)).toBeCloseTo(50)
  })

  it('handles a degenerate segment', () => {
    expect(distanceToSegment({ x: 3, y: 4 }, a, a)).toBeCloseTo(5)
  })
})

describe('pathLength', () => {
  it('sums segment lengths', () => {
    expect(
      pathLength([
        { x: 0, y: 0 },
        { x: 3, y: 4 },
        { x: 3, y: 14 },
      ]),
    ).toBeCloseTo(15)
  })

  it('is zero for fewer than two points', () => {
    expect(pathLength([])).toBe(0)
    expect(pathLength([{ x: 1, y: 1 }])).toBe(0)
  })
})
