import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearRegisteredShapes,
  drawElement,
  elementAtPoint,
  hitTestElement,
  registerShape,
} from './registry'
import { createDefaultStyle, type Element, type Point } from './types'

function rect(overrides: Partial<Element> = {}): Element {
  return {
    id: 'r1',
    type: 'rectangle',
    x: 0,
    y: 0,
    w: 100,
    h: 50,
    rotation: 0,
    style: createDefaultStyle(),
    ...overrides,
  } as Element
}

describe('shape registry', () => {
  beforeEach(() => {
    clearRegisteredShapes()
  })

  it('dispatches draw to the registered handler', () => {
    const draw = vi.fn()
    const hitTest = vi.fn(() => false)
    registerShape('rectangle', { draw, hitTest })

    const ctx = {} as CanvasRenderingContext2D
    const element = rect()
    drawElement(ctx, element)

    expect(draw).toHaveBeenCalledTimes(1)
    expect(draw).toHaveBeenCalledWith(ctx, element)
  })

  it('hits when the registered handler says so', () => {
    registerShape('rectangle', {
      draw: () => undefined,
      hitTest: () => true,
    })

    expect(hitTestElement(rect(), { x: 999, y: -50 })).toBe(true)
  })

  it('falls back to bounding-box drawing and hit testing', () => {
    // Nothing registered: the generic fallback applies to every type.
    expect(hitTestElement(rect({ x: 10, y: 10, w: 40, h: 40 }), { x: 20, y: 20 })).toBe(true)
    expect(hitTestElement(rect({ x: 10, y: 10, w: 40, h: 40 }), { x: 100, y: 20 })).toBe(false)

    const calls: string[] = []
    const ctx = new Proxy({} as CanvasRenderingContext2D, {
      get: (_target, prop: string) => {
        if (prop === 'setLineDash') return () => calls.push('setLineDash')
        if (prop === 'strokeRect') return () => calls.push('strokeRect')
        if (prop === 'fillText') return () => calls.push('fillText')
        if (prop === 'save' || prop === 'restore') return () => calls.push(prop)
        return undefined
      },
      set: () => true,
    })
    drawElement(ctx, rect())
    expect(calls).toContain('strokeRect')
    expect(calls).toContain('fillText')
  })

  it('hit tests through rotation', () => {
    // A 100x10 bar rotated 90° about its centre reaches down to (50, 50).
    const flat = rect({ w: 100, h: 10 })
    const upright = rect({ w: 100, h: 10, rotation: 90 })
    const point: Point = { x: 50, y: 50 }

    expect(hitTestElement(flat, point)).toBe(false)
    expect(hitTestElement(upright, point)).toBe(true)
  })

  it('returns the topmost element at a point', () => {
    const scene = {
      elements: [
        rect({ id: 'bottom', x: 0, y: 0, w: 200, h: 200 }),
        rect({ id: 'top', x: 50, y: 50, w: 100, h: 100 }),
      ],
    }

    expect(elementAtPoint(scene, { x: 10, y: 10 })?.id).toBe('bottom')
    expect(elementAtPoint(scene, { x: 75, y: 75 })?.id).toBe('top')
    expect(elementAtPoint(scene, { x: 500, y: 500 })).toBeNull()
  })
})
