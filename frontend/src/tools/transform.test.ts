import { describe, expect, it } from 'vitest'
import type { Element } from '../engine/types'
import { createDefaultStyle } from '../engine/types'
import {
  angleAt,
  handleAt,
  handlePoints,
  normalizeAngle,
  resizeElement,
  rotateElement,
} from './transform'

const box = { x: 0, y: 0, w: 100, h: 50 }

function rect(): Element {
  return { id: 'r', type: 'rectangle', ...box, rotation: 0, style: createDefaultStyle() }
}

function line(): Element {
  return {
    id: 'l',
    type: 'line',
    ...box,
    rotation: 0,
    style: createDefaultStyle(),
    from: { x: 10, y: 10 },
    to: { x: 90, y: 40 },
  }
}

describe('handlePoints', () => {
  it('places eight resize handles plus the rotate handle', () => {
    const points = handlePoints(box, 1)
    expect(points).toHaveLength(9)
    expect(points.filter((p) => p.id !== 'rotate').map((p) => p.id)).toEqual([
      'nw',
      'n',
      'ne',
      'e',
      'se',
      's',
      'sw',
      'w',
    ])
    expect(points.find((p) => p.id === 'nw')).toMatchObject({ x: 0, y: 0 })
    expect(points.find((p) => p.id === 'e')).toMatchObject({ x: 100, y: 25 })
    expect(points.find((p) => p.id === 'se')).toMatchObject({ x: 100, y: 50 })
    expect(points.find((p) => p.id === 'rotate')).toMatchObject({ x: 50, y: -26 })
  })

  it('keeps handles screen-sized by dividing with zoom', () => {
    const rotate = handlePoints(box, 2).find((p) => p.id === 'rotate')
    expect(rotate).toMatchObject({ x: 50, y: -13 })
  })
})

describe('handleAt', () => {
  it('grabs a corner within the hit slop', () => {
    expect(handleAt(box, { x: 104, y: 47 }, 1)).toBe('se')
    expect(handleAt(box, { x: 50, y: 50 }, 1)).toBe('s')
  })

  it('grabs the rotate handle above the box', () => {
    expect(handleAt(box, { x: 50, y: -26 }, 1)).toBe('rotate')
    expect(handleAt(box, { x: 53, y: -29 }, 1)).toBe('rotate')
  })

  it('returns null away from handles', () => {
    expect(handleAt(box, { x: 50, y: 25 }, 1)).toBeNull()
    expect(handleAt(box, { x: 130, y: 60 }, 1)).toBeNull()
    expect(handleAt(box, { x: 50, y: -60 }, 1)).toBeNull()
  })

  it('scales the hit area with zoom', () => {
    // At zoom 2 the same world offset is twice as far on screen.
    expect(handleAt(box, { x: 104, y: 47 }, 2)).toBeNull()
    expect(handleAt(box, { x: 102, y: 48.5 }, 2)).toBe('se')
  })
})

describe('resizeElement', () => {
  it('grows from the corner opposite the dragged handle', () => {
    expect(resizeElement(rect(), 'se', { x: 150, y: 80 })).toMatchObject({
      x: 0,
      y: 0,
      w: 150,
      h: 80,
    })
    expect(resizeElement(rect(), 'nw', { x: -20, y: -10 })).toMatchObject({
      x: -20,
      y: -10,
      w: 120,
      h: 60,
    })
  })

  it('changes only one axis on edge handles', () => {
    expect(resizeElement(rect(), 'e', { x: 200, y: 999 })).toMatchObject({
      x: 0,
      y: 0,
      w: 200,
      h: 50,
    })
    expect(resizeElement(rect(), 'n', { x: 999, y: 20 })).toMatchObject({
      x: 0,
      y: 20,
      w: 100,
      h: 30,
    })
  })

  it('clamps to the minimum size when dragged past the anchor', () => {
    expect(resizeElement(rect(), 'nw', { x: 400, y: 400 })).toMatchObject({
      x: 99,
      y: 49,
      w: 1,
      h: 1,
    })
    expect(resizeElement(rect(), 'se', { x: -100, y: -100 })).toMatchObject({
      x: 0,
      y: 0,
      w: 1,
      h: 1,
    })
  })

  it('scales line endpoints with the box', () => {
    const resized = resizeElement(line(), 'e', { x: 190, y: 0 })
    expect(resized).toMatchObject({ x: 0, y: 0, w: 190, h: 50 })
    // sx = 190/100, sy = 1
    expect(resized.type === 'line' && resized.from).toEqual({ x: 19, y: 10 })
    expect(resized.type === 'line' && resized.to).toEqual({ x: 171, y: 40 })
  })

  it('scales freehand points with the box', () => {
    const freehand: Element = {
      id: 'f',
      type: 'freehand',
      ...box,
      rotation: 0,
      style: createDefaultStyle(),
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 50 },
      ],
    }
    const resized = resizeElement(freehand, 's', { x: 0, y: 100 })
    expect(resized).toMatchObject({ x: 0, y: 0, w: 100, h: 100 })
    expect(resized.type === 'freehand' && resized.points).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 100 },
    ])
  })
})

describe('rotateElement', () => {
  const center = { x: 50, y: 25 }

  it('rotates by the angle swept since the drag started', () => {
    // Start straight up (-90°), drag to the right (0°): +90°.
    const start = angleAt(center, { x: 50, y: -75 })
    const rotated = rotateElement(rect(), center, { x: 150, y: 25 }, start)
    expect(rotated.rotation).toBeCloseTo(90, 5)
  })

  it('preserves the starting rotation offset', () => {
    const element = { ...rect(), rotation: 45 }
    const start = angleAt(center, { x: 150, y: 25 })
    const rotated = rotateElement(element, center, { x: 50, y: -75 }, start)
    expect(rotated.rotation).toBeCloseTo(normalizeAngle(45 - 90), 5)
  })

  it('normalises degrees into [0, 360)', () => {
    expect(normalizeAngle(-10)).toBe(350)
    expect(normalizeAngle(370)).toBe(10)
    expect(normalizeAngle(720)).toBe(0)
  })
})
