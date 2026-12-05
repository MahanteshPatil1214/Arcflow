import type { Camera } from './camera'

export const GRID_BASE = 32
export const GRID_MIN_SCREEN_PX = 16
export const GRID_COLOR = '#cbd5e1'
export const GRID_DOT_SIZE = 2

/**
 * World-space distance between grid dots for the given zoom, doubled until
 * the on-screen spacing is at least GRID_MIN_SCREEN_PX (keeps the grid
 * readable at any zoom level without moiré).
 */
export function gridSizeForZoom(zoom: number): number {
  let size = GRID_BASE
  while (size * zoom < GRID_MIN_SCREEN_PX) size *= 2
  return size
}

function mod(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor
}

export function drawGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  camera: Camera,
): void {
  const step = gridSizeForZoom(camera.zoom) * camera.zoom
  const offsetX = mod(camera.x, step)
  const offsetY = mod(camera.y, step)

  ctx.fillStyle = GRID_COLOR
  for (let x = offsetX; x < width; x += step) {
    for (let y = offsetY; y < height; y += step) {
      ctx.fillRect(
        Math.round(x) - GRID_DOT_SIZE / 2,
        Math.round(y) - GRID_DOT_SIZE / 2,
        GRID_DOT_SIZE,
        GRID_DOT_SIZE,
      )
    }
  }
}
