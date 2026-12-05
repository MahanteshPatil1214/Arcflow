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
})
