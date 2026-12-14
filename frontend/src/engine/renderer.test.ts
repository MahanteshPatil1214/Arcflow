import { describe, expect, it, vi } from 'vitest'
import { render } from './renderer'
import { demoScene } from './demoScene'
import { createDefaultStyle, type Element, type Scene } from './types'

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
  } as unknown as CanvasRenderingContext2D & Record<string, ReturnType<typeof vi.fn>>
}

function sceneWith(...elements: Element[]): Scene {
  return { elements }
}

const camera = { x: 0, y: 0, zoom: 1 }

describe('render', () => {
  it('clears the frame and draws the grid', () => {
    const ctx = mockContext()
    render(ctx, { elements: [] }, camera, 800, 600, 1)

    expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 800, 600)
    expect(ctx.fillRect).toHaveBeenCalled() // grid dots
  })

  it('sets the world transform from the camera', () => {
    const ctx = mockContext()
    render(ctx, { elements: [] }, { x: 30, y: -20, zoom: 2 }, 800, 600, 2)

    expect(ctx.setTransform).toHaveBeenCalledWith(4, 0, 0, 4, 60, -40)
  })

  it('draws each element inside a save/restore pair', () => {
    const ctx = mockContext()
    render(ctx, demoScene, camera, 800, 600, 1)

    expect(ctx.save).toHaveBeenCalledTimes(demoScene.elements.length)
    expect(ctx.restore).toHaveBeenCalledTimes(demoScene.elements.length)
  })

  it('rotates elements with a non-zero rotation', () => {
    const ctx = mockContext()
    const element: Element = {
      id: 'r',
      type: 'rectangle',
      x: 0,
      y: 0,
      w: 10,
      h: 10,
      rotation: 45,
      style: createDefaultStyle(),
    }
    render(ctx, sceneWith(element), camera, 800, 600, 1)

    // 45° about the centre (5, 5)
    expect(ctx.translate).toHaveBeenCalledWith(5, 5)
    expect(ctx.rotate).toHaveBeenCalledWith(Math.PI / 4)
  })

  it('applies element opacity', () => {
    const ctx = mockContext()
    const element: Element = {
      id: 'r',
      type: 'rectangle',
      x: 0,
      y: 0,
      w: 10,
      h: 10,
      rotation: 0,
      style: { ...createDefaultStyle(), opacity: 0.4 },
    }
    render(ctx, sceneWith(element), camera, 800, 600, 1)

    expect(ctx.globalAlpha).toBe(0.4)
  })

  it('draws selection outlines for selected elements', () => {
    const ctx = mockContext()
    const element: Element = {
      id: 'r',
      type: 'rectangle',
      x: 0,
      y: 0,
      w: 100,
      h: 50,
      rotation: 0,
      style: createDefaultStyle(),
    }
    render(ctx, sceneWith(element), camera, 800, 600, 1, { selected: ['r'] })

    // Outline expanded by half the (2px) selection width.
    expect(ctx.strokeRect).toHaveBeenCalledWith(-1, -1, 102, 52)
    expect(ctx.strokeStyle).toBe('#2563eb')
  })

  it('draws resize handles and the rotate knob for a single selection', () => {
    const ctx = mockContext()
    const element: Element = {
      id: 'r',
      type: 'rectangle',
      x: 0,
      y: 0,
      w: 100,
      h: 50,
      rotation: 0,
      style: createDefaultStyle(),
    }
    render(ctx, sceneWith(element), camera, 800, 600, 1, {
      handles: { x: 0, y: 0, w: 100, h: 50, rotation: 0 },
    })

    expect(ctx.strokeRect).toHaveBeenCalledWith(-4, -4, 8, 8) // nw handle
    expect(ctx.strokeRect).toHaveBeenCalledWith(96, 46, 8, 8) // se handle
    expect(ctx.arc).toHaveBeenCalledWith(50, -26, 4, 0, Math.PI * 2) // rotate knob
  })

  it('draws the marquee fill', () => {
    const ctx = mockContext()
    render(ctx, { elements: [] }, camera, 800, 600, 1, {
      marquee: { x: 10, y: 20, w: 100, h: 50 },
    })

    expect(ctx.fillRect).toHaveBeenCalledWith(10, 20, 100, 50)
    expect(ctx.strokeRect).toHaveBeenCalledWith(10, 20, 100, 50)
  })
})
