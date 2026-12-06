import { describe, expect, it } from 'vitest'
import type { ArrowElement, LineElement, RectangleElement } from '../engine/types'
import { createDefaultStyle } from '../engine/types'
import { bindEndpoints, edgePoint, isConnector, resolveBindings } from './binding'

function rect(id: string, x = 0, y = 0, w = 100, h = 50): RectangleElement {
  return { id, type: 'rectangle', x, y, w, h, rotation: 0, style: createDefaultStyle() }
}

function arrow(): ArrowElement {
  return {
    id: 'arr',
    type: 'arrow',
    x: 50,
    y: 25,
    w: 250,
    h: 75,
    rotation: 0,
    style: createDefaultStyle(),
    from: { x: 50, y: 25 },
    to: { x: 300, y: 100 },
  }
}

function line(): LineElement {
  return {
    id: 'ln',
    type: 'line',
    x: 0,
    y: 0,
    w: 10,
    h: 10,
    rotation: 0,
    style: createDefaultStyle(),
    from: { x: 0, y: 0 },
    to: { x: 10, y: 10 },
  }
}

describe('isConnector', () => {
  it('recognises lines and arrows only', () => {
    expect(isConnector(arrow())).toBe(true)
    expect(isConnector(line())).toBe(true)
    expect(isConnector(rect('a'))).toBe(false)
  })
})

describe('edgePoint', () => {
  it('parks on the border towards the other endpoint', () => {
    // Centre (50,25), target far right → right edge midpoint.
    expect(edgePoint(rect('a'), { x: 500, y: 25 })).toEqual({ x: 100, y: 25 })
    // Target aligned with the top-right corner direction → the corner itself.
    expect(edgePoint(rect('a'), { x: 1050, y: -475 })).toEqual({ x: 100, y: 0 })
    // Target directly below → bottom edge midpoint.
    expect(edgePoint(rect('a'), { x: 50, y: 999 })).toEqual({ x: 50, y: 50 })
  })

  it('returns the centre when the target is the centre', () => {
    expect(edgePoint(rect('a'), { x: 50, y: 25 })).toEqual({ x: 50, y: 25 })
  })

  it('accounts for rotation', () => {
    // Box rotated 90° clockwise: its bottom edge faces world +y.
    const rotated = { ...rect('r'), rotation: 90 }
    expect(edgePoint(rotated, { x: 50, y: 400 })).toEqual({ x: 50, y: 75 })
  })
})

describe('bindEndpoints', () => {
  // `from` (50,25) sits inside `start`; `to` (300,100) inside `end`.
  const start = () => rect('start', 0, 0)
  const end = () => rect('end', 280, 80)

  it('binds and snaps both endpoints to shapes underneath', () => {
    const connector = arrow()
    const bound = bindEndpoints(connector, [start(), end()])

    expect(bound.fromId).toBe('start')
    expect(bound.toId).toBe('end')
    // Snapped onto each shape's border along the ray to the other end.
    expect(bound.from).toEqual(edgePoint(start(), connector.to))
    expect(bound.to).toEqual(edgePoint(end(), bound.from))
    // Bounds follow the snapped endpoints.
    expect(bound.x).toBe(Math.min(bound.from.x, bound.to.x))
    expect(bound.y).toBe(Math.min(bound.from.y, bound.to.y))
  })

  it('binds only the endpoint that lands on a shape', () => {
    const bound = bindEndpoints(arrow(), [start()])
    expect(bound.fromId).toBe('start')
    expect(bound.toId).toBeUndefined()
    expect(bound.to).toEqual({ x: 300, y: 100 })
  })

  it('returns the same object when nothing binds', () => {
    const connector = arrow()
    expect(bindEndpoints(connector, [])).toBe(connector)
  })
})

describe('resolveBindings', () => {
  it('follows a moved shape and updates the connector bounds', () => {
    const box = rect('box', 0, 0) // contains the arrow start (50,25)
    const bound = bindEndpoints(arrow(), [box])
    expect(bound.fromId).toBe('box')

    const movedBox = { ...box, x: 100, y: 100 }
    const resolved = resolveBindings([movedBox, bound])
    const connector = resolved[1] as ArrowElement

    expect(connector.from).toEqual(edgePoint(movedBox, bound.to))
    expect(connector.x).toBe(Math.min(connector.from.x, connector.to.x))
    expect(connector.y).toBe(Math.min(connector.from.y, connector.to.y))
  })

  it('keeps the endpoint when the target disappears', () => {
    const bound = bindEndpoints(arrow(), [rect('box')])
    const endpoint = bound.from

    const connector = resolveBindings([bound])[0] as ArrowElement
    expect(connector.fromId).toBeUndefined()
    expect(connector.from).toEqual(endpoint)
  })

  it('returns the same array when nothing needs resolving', () => {
    const elements = [rect('box'), arrow()]
    expect(resolveBindings(elements)).toBe(elements)
  })

  it('resolves both bound endpoints in one pass', () => {
    const a = rect('a', 0, 0) // contains the arrow start
    const b = rect('b', 280, 60) // contains the arrow end
    const bound = bindEndpoints(arrow(), [a, b])

    const connector = resolveBindings([a, bound, b])[1] as ArrowElement
    expect(connector.from).toEqual(edgePoint(a, bound.to))
    expect(connector.to).toEqual(edgePoint(b, connector.from))
  })
})
