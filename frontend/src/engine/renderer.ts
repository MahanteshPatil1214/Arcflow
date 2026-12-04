import type { Camera } from './camera'
import { drawGrid } from './grid'
import { drawElement } from './registry'
import type { Scene } from './types'

/**
 * Full render pass for one frame:
 * clear -> grid (screen space) -> elements (world space).
 *
 * The context's transform is left as the world transform afterwards;
 * callers should not rely on it persisting between frames.
 */
export function render(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  camera: Camera,
  width: number,
  height: number,
  dpr: number,
): void {
  // Screen space: grid and clearing.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  drawGrid(ctx, width, height, camera)

  // World space: everything else.
  const scale = camera.zoom * dpr
  ctx.setTransform(scale, 0, 0, scale, camera.x * dpr, camera.y * dpr)

  for (const element of scene.elements) {
    ctx.save()
    ctx.globalAlpha = element.style.opacity
    if (element.rotation) {
      const cx = element.x + element.w / 2
      const cy = element.y + element.h / 2
      ctx.translate(cx, cy)
      ctx.rotate((element.rotation * Math.PI) / 180)
      ctx.translate(-cx, -cy)
    }
    drawElement(ctx, element)
    ctx.restore()
  }
}
