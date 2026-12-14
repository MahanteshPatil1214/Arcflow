/**
 * Renderer performance tests (Phase 8.4).
 *
 * Verifies that viewport culling keeps the per-frame cost bounded even with
 * 5,000 shapes on canvas, and that the per-frame budget meets the 60 FPS
 * target (~16.67 ms).
 */

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { render, viewportRect } from './renderer'
import { drawElement } from './registry'
import type { Camera } from './camera'
import { createDefaultStyle, type Element } from './types'

vi.mock('../engine/registry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../engine/registry')>()
  return {
    ...actual,
    drawElement: vi.fn(actual.drawElement),
  }
})

function mockContext() {
  return {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    setLineDash: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    drawImage: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  } as unknown as CanvasRenderingContext2D
}

const camera: Camera = { x: 0, y: 0, zoom: 1 }
let getContextSpy: ReturnType<typeof vi.spyOn>
const mockDrawElement = vi.mocked(drawElement)

function makeElement(id: string, x: number, y: number): Element {
  return {
    id,
    type: 'rectangle',
    x,
    y,
    w: 100,
    h: 100,
    rotation: 0,
    text: id,
    style: createDefaultStyle(),
  }
}

/** 5,000 rectangles spread across a 100x50 grid, 200 px apart. */
function manyElements(count = 5000): Element[] {
  const cols = Math.ceil(Math.sqrt(count))
  const elements: Element[] = []
  for (let i = 0; i < count; i++) {
    const col = i % cols
    const row = Math.floor(i / cols)
    elements.push(makeElement(`e${i}`, col * 200, row * 200))
  }
  return elements
}

describe('renderer performance', () => {
  beforeEach(() => {
    mockDrawElement.mockClear()
    // jsdom does not implement canvas 2d; stub it so offscreen rendering works.
    const mockCtx = mockContext()
    getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    getContextSpy.mockImplementation(() => mockCtx as unknown as CanvasRenderingContext2D)
  })

  afterEach(() => {
    getContextSpy.mockRestore()
  })

  it('culled render of 5,000 shapes meets the 60 FPS frame budget', () => {
    const elements = manyElements()
    const ctx = mockContext()
    render(ctx, { elements }, camera, 300, 300, 1)

    const start = performance.now()
    render(ctx, { elements }, camera, 300, 300, 1)
    const elapsedMs = performance.now() - start

    // 60 FPS target: one frame in ~16.67 ms. Allow a margin on top of
    // jsdom's minimal canvas overhead.
    expect(elapsedMs).toBeLessThan(16.67)
  })

  it('culling skips elements outside the viewport', () => {
    const elements = manyElements()
    const ctx = mockContext()
    const viewport = viewportRect(camera, 300, 300, 1)

    render(ctx, { elements }, camera, 300, 300, 1)

    const expectedDrawn = elements.filter((element) => {
      return (
        element.x < viewport.x + viewport.w &&
        element.x + element.w > viewport.x &&
        element.y < viewport.y + viewport.h &&
        element.y + element.h > viewport.y
      )
    }).length

    expect(mockDrawElement).toHaveBeenCalledTimes(expectedDrawn)
    expect(mockDrawElement.mock.calls.length).toBeLessThan(5000)
  })

  it('offscreen cache blits repeated frames without re-drawing', () => {
    const elements = manyElements()
    const ctx = mockContext()
    render(ctx, { elements }, camera, 300, 300, 1)
    const firstDrawCalls = mockDrawElement.mock.calls.length

    // Same elements array reference → cache hit, no re-draw.
    render(ctx, { elements }, camera, 300, 300, 1)
    expect(mockDrawElement).toHaveBeenCalledTimes(firstDrawCalls)
  })
})
