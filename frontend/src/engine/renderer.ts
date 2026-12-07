import type { Camera } from './camera'
import { drawGrid } from './grid'
import { drawElement } from './registry'
import { handlePoints, HANDLE_SIZE } from '../tools/transform'
import type { Element, Scene } from './types'

/** Selection highlights drawn on top of the elements (world space). */
export interface RenderOverlay {
  /** Ids of selected elements — drawn with a focus outline. */
  selected?: readonly string[]
  /** Marquee box while box-selecting, in world coordinates. */
  marquee?: { x: number; y: number; w: number; h: number } | null
  /** Single-selection transform handles (rotates with the element). */
  handles?: { x: number; y: number; w: number; h: number; rotation: number } | null
}

/** Selection outline colour and width in screen pixels. */
const SELECTION_COLOR = '#2563eb'
const SELECTION_WIDTH = 2

/**
 * Full render pass for one frame:
 * clear -> grid (screen space) -> elements (world space) -> overlay.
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
  overlay?: RenderOverlay,
): void {
  // Screen space: grid and clearing.
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  drawGrid(ctx, width, height, camera)

  // World space: everything else.
  const scale = camera.zoom * dpr
  ctx.setTransform(scale, 0, 0, scale, camera.x * dpr, camera.y * dpr)

  drawElements(ctx, scene.elements)

  drawOverlay(ctx, scene, camera, overlay)
}

/**
 * Draw the scene's elements in world coordinates (no grid, no overlay).
 * Shared by the frame renderer and the PNG exporter.
 */
export function drawElements(ctx: CanvasRenderingContext2D, elements: readonly Element[]): void {
  for (const element of elements) {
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

/** Focus outlines for the selection and the in-progress marquee. */
function drawOverlay(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  camera: Camera,
  overlay?: RenderOverlay,
): void {
  if (!overlay) return
  const width = SELECTION_WIDTH / camera.zoom
  const pad = width / 2

  if (overlay.selected?.length) {
    const selected = new Set(overlay.selected)
    for (const element of scene.elements) {
      if (!selected.has(element.id)) continue
      ctx.save()
      ctx.globalAlpha = 1
      if (element.rotation) {
        const cx = element.x + element.w / 2
        const cy = element.y + element.h / 2
        ctx.translate(cx, cy)
        ctx.rotate((element.rotation * Math.PI) / 180)
        ctx.translate(-cx, -cy)
      }
      ctx.strokeStyle = SELECTION_COLOR
      ctx.lineWidth = width
      ctx.strokeRect(
        element.x - pad,
        element.y - pad,
        element.w + pad * 2,
        element.h + pad * 2,
      )
      ctx.restore()
    }
  }

  const marquee = overlay.marquee
  if (marquee && (marquee.w > 0 || marquee.h > 0)) {
    ctx.save()
    ctx.globalAlpha = 1
    ctx.fillStyle = 'rgba(37, 99, 235, 0.10)'
    ctx.fillRect(marquee.x, marquee.y, marquee.w, marquee.h)
    ctx.strokeStyle = SELECTION_COLOR
    ctx.lineWidth = width
    ctx.strokeRect(marquee.x, marquee.y, marquee.w, marquee.h)
    ctx.restore()
  }

  const handles = overlay.handles
  if (handles) {
    const size = HANDLE_SIZE / camera.zoom
    ctx.save()
    ctx.globalAlpha = 1
    if (handles.rotation) {
      const cx = handles.x + handles.w / 2
      const cy = handles.y + handles.h / 2
      ctx.translate(cx, cy)
      ctx.rotate((handles.rotation * Math.PI) / 180)
      ctx.translate(-cx, -cy)
    }
    ctx.strokeStyle = SELECTION_COLOR
    ctx.lineWidth = width
    ctx.fillStyle = '#ffffff'

    for (const point of handlePoints(handles, camera.zoom)) {
      if (point.id === 'rotate') {
        ctx.beginPath()
        ctx.arc(point.x, point.y, size / 2, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      } else {
        ctx.fillRect(point.x - size / 2, point.y - size / 2, size, size)
        ctx.strokeRect(point.x - size / 2, point.y - size / 2, size, size)
      }
    }
    ctx.restore()
  }
}
