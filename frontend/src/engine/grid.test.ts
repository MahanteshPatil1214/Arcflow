import { describe, expect, it } from 'vitest'
import { drawGrid, GRID_MIN_SCREEN_PX, gridSizeForZoom } from './grid'

describe('grid', () => {
  it('uses the base size when zoomed in enough', () => {
    expect(gridSizeForZoom(1)).toBe(32)
    expect(gridSizeForZoom(8)).toBe(32)
  })

  it('coarsens the grid at low zoom levels', () => {
    expect(gridSizeForZoom(0.05)).toBe(512)
  })

  it('always keeps at least the minimum on-screen spacing', () => {
    for (let zoom = 0.05; zoom <= 8; zoom *= 1.1) {
      expect(gridSizeForZoom(zoom) * zoom).toBeGreaterThanOrEqual(GRID_MIN_SCREEN_PX)
    }
  })

  it('draws dots inside the viewport', () => {
    const calls: Array<[number, number, number, number]> = []
    const ctx = {
      fillStyle: '',
      fillRect: (x: number, y: number, w: number, h: number) => calls.push([x, y, w, h]),
    } as unknown as CanvasRenderingContext2D

    drawGrid(ctx, 100, 50, { x: 0, y: 0, zoom: 1 })

    expect(calls.length).toBeGreaterThan(0)
    // 32px grid in a 100x50 viewport => x in {0,32,64,96}, y in {0,32},
    // dots centred on each grid point (offset by half the dot size).
    expect(calls).toContainEqual([-1, -1, 2, 2])
    expect(calls).toContainEqual([95, 31, 2, 2])
    expect(calls.every(([, , w, h]) => w === 2 && h === 2)).toBe(true)
  })
})
