import { describe, expect, it, vi } from 'vitest'
import type { DiamondElement, EllipseElement, RectangleElement, Style } from '../engine/types'
import { createDefaultStyle } from '../engine/types'
import { diamond } from './diamond'
import { ellipse } from './ellipse'
import { rectangle } from './rectangle'

function style(overrides: Partial<Style> = {}): Style {
  return { ...createDefaultStyle(), ...overrides }
}

function mockCtx() {
  return {
    beginPath: vi.fn(),
    ellipse: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: '',
    lineCap: '',
  } as unknown as CanvasRenderingContext2D & Record<string, ReturnType<typeof vi.fn>>
}

describe('rectangle', () => {
  const element: RectangleElement = {
    id: 'r',
    type: 'rectangle',
    x: 0,
    y: 0,
    w: 100,
    h: 50,
    rotation: 0,
    style: style(),
  }

  it('hit tests inside, outside and on the edge', () => {
    expect(rectangle.hitTest(element, { x: 50, y: 25 })).toBe(true)
    expect(rectangle.hitTest(element, { x: -1, y: 25 })).toBe(false)
    expect(rectangle.hitTest(element, { x: 100, y: 50 })).toBe(true)
    expect(rectangle.hitTest(element, { x: 101, y: 51 })).toBe(false)
  })

  it('strokes the bounding box', () => {
    const ctx = mockCtx()
    rectangle.draw(ctx, element)

    expect(ctx.strokeRect).toHaveBeenCalledWith(0, 0, 100, 50)
    expect(ctx.fillRect).not.toHaveBeenCalled()
  })

  it('fills when the style has a fill', () => {
    const ctx = mockCtx()
    rectangle.draw(ctx, { ...element, style: style({ fill: '#e2e8f0' }) })

    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 100, 50)
  })
})

describe('ellipse', () => {
  const element: EllipseElement = {
    id: 'e',
    type: 'ellipse',
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    rotation: 0,
    style: style(),
  }

  it('hit tests inside the ellipse, not in the bbox corners', () => {
    expect(ellipse.hitTest(element, { x: 50, y: 50 })).toBe(true) // centre
    expect(ellipse.hitTest(element, { x: 50, y: 5 })).toBe(true) // top edge midpoint
    expect(ellipse.hitTest(element, { x: 95, y: 95 })).toBe(false) // bbox corner
  })

  it('does not hit degenerate ellipses', () => {
    expect(ellipse.hitTest({ ...element, w: 0 }, { x: 50, y: 50 })).toBe(false)
  })

  it('draws an ellipse through the bounding box centre', () => {
    const ctx = mockCtx()
    ellipse.draw(ctx, element)

    expect(ctx.ellipse).toHaveBeenCalledWith(50, 50, 50, 50, 0, 0, Math.PI * 2)
    expect(ctx.stroke).toHaveBeenCalled()
    expect(ctx.fill).not.toHaveBeenCalled()
  })
})

describe('diamond', () => {
  const element: DiamondElement = {
    id: 'd',
    type: 'diamond',
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    rotation: 0,
    style: style(),
  }

  it('hit tests the diamond, not the bbox corners', () => {
    expect(diamond.hitTest(element, { x: 50, y: 50 })).toBe(true) // centre
    expect(diamond.hitTest(element, { x: 50, y: 0 })).toBe(true) // top vertex
    expect(diamond.hitTest(element, { x: 5, y: 5 })).toBe(false) // bbox corner
    expect(diamond.hitTest(element, { x: 95, y: 40 })).toBe(false) // in bbox, outside diamond
  })

  it('draws through the edge midpoints', () => {
    const ctx = mockCtx()
    diamond.draw(ctx, element)

    expect(ctx.moveTo).toHaveBeenCalledWith(50, 0)
    expect(ctx.lineTo).toHaveBeenNthCalledWith(1, 100, 50)
    expect(ctx.lineTo).toHaveBeenNthCalledWith(2, 50, 100)
    expect(ctx.lineTo).toHaveBeenNthCalledWith(3, 0, 50)
    expect(ctx.closePath).toHaveBeenCalled()
    expect(ctx.stroke).toHaveBeenCalled()
  })

  it('fills when the style has a fill', () => {
    const ctx = mockCtx()
    diamond.draw(ctx, { ...element, style: style({ fill: '#fef3c7' }) })

    expect(ctx.fill).toHaveBeenCalled()
  })
})
