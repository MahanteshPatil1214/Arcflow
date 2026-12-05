import { describe, expect, it } from 'vitest'
import {
  clampZoom,
  initialCamera,
  MAX_ZOOM,
  MIN_ZOOM,
  panBy,
  screenToWorld,
  worldToScreen,
  zoomAt,
  type Camera,
} from './camera'

const anchor = { x: 300, y: 180 }

describe('camera', () => {
  it('converts between screen and world coordinates', () => {
    const camera: Camera = { x: 120, y: -40, zoom: 2 }
    const world = { x: 55, y: -13 }
    const screen = worldToScreen(world, camera)
    expect(screen).toEqual({ x: 230, y: -66 })

    const back = screenToWorld(screen, camera)
    expect(back.x).toBeCloseTo(world.x)
    expect(back.y).toBeCloseTo(world.y)
  })

  it('round-trips any point through any camera', () => {
    const camera: Camera = { x: -33.5, y: 210, zoom: 0.37 }
    const screen = { x: 640, y: 360 }
    const back = worldToScreen(screenToWorld(screen, camera), camera)
    expect(back.x).toBeCloseTo(screen.x)
    expect(back.y).toBeCloseTo(screen.y)
  })

  it('zooms at a point without moving what is under it', () => {
    const camera: Camera = { x: 100, y: -50, zoom: 1 }
    const underAnchor = screenToWorld(anchor, camera)

    const zoomed = zoomAt(camera, anchor, 2.5)

    const stillThere = worldToScreen(underAnchor, zoomed)
    expect(stillThere.x).toBeCloseTo(anchor.x)
    expect(stillThere.y).toBeCloseTo(anchor.y)
  })

  it('keeps the anchor fixed when zoom hits the limits', () => {
    for (const factor of [1e6, 1e-6]) {
      const camera: Camera = { x: 10, y: 20, zoom: 1 }
      const underAnchor = screenToWorld(anchor, camera)
      const zoomed = zoomAt(camera, anchor, factor)

      expect(zoomed.zoom).toBe(factor > 1 ? MAX_ZOOM : MIN_ZOOM)

      const stillThere = worldToScreen(underAnchor, zoomed)
      expect(stillThere.x).toBeCloseTo(anchor.x)
      expect(stillThere.y).toBeCloseTo(anchor.y)
    }
  })

  it('clamps zoom', () => {
    expect(clampZoom(0.001)).toBe(MIN_ZOOM)
    expect(clampZoom(999)).toBe(MAX_ZOOM)
    expect(clampZoom(1)).toBe(1)
  })

  it('pans by a screen-space delta', () => {
    const camera = panBy(initialCamera, 30, -12)
    expect(camera).toEqual({ x: 30, y: -12, zoom: 1 })
  })
})
