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

/** World-space rectangle currently visible through the canvas viewport. */
export interface ViewportRect {
  x: number
  y: number
  w: number
  h: number
}

/**
 * The world-space rectangle covered by the canvas viewport.
 *
 * The canvas transform is device = world * (zoom * dpr) + (camera.x * dpr,
 * camera.y * dpr), so the visible device rect [0, width] x [0, height]
 * maps to the world rect below.
 */
export function viewportRect(
  camera: Camera,
  width: number,
  height: number,
  dpr: number,
): ViewportRect {
  const worldW = width / (camera.zoom * dpr)
  const worldH = height / (camera.zoom * dpr)
  return {
    x: -camera.x / camera.zoom,
    y: -camera.y / camera.zoom,
    w: worldW,
    h: worldH,
  }
}

/** True when an element's bounding box overlaps the viewport rect. */
export function overlapsViewport(element: Element, viewport: ViewportRect): boolean {
  return (
    element.x < viewport.x + viewport.w &&
    element.x + element.w > viewport.x &&
    element.y < viewport.y + viewport.h &&
    element.y + element.h > viewport.y
  )
}

/**
 * Offscreen render cache (Phase 8.4).
 *
 * Elements that do not rotate are rendered once to an offscreen canvas and
 * blitted on subsequent frames. The cache is keyed by element id and
 * invalidated whenever the elements array reference changes (which happens
 * on every edit, since elements are immutable). During pan/zoom the array
 * reference is stable, so cached elements are blitted instead of re-drawn.
 */

interface CacheEntry {
  canvas: HTMLCanvasElement
  revision: number
}

const offscreenCache = new Map<string, CacheEntry>()
let cacheRevision = 0
let lastElements: readonly Element[] | null = null

function noteElements(elements: readonly Element[]): void {
  if (elements !== lastElements) {
    lastElements = elements
    cacheRevision += 1
    offscreenCache.clear()
  }
}

function cachedCanvas(element: Element): HTMLCanvasElement | null {
  const entry = offscreenCache.get(element.id)
  if (entry && entry.revision === cacheRevision) return entry.canvas
  return null
}

function storeCanvas(element: Element, canvas: HTMLCanvasElement): void {
  offscreenCache.set(element.id, { canvas, revision: cacheRevision })
}

/** Draw one element into `ctx`, applying opacity and rotation around its centre. */
function drawElementInto(ctx: CanvasRenderingContext2D, element: Element): void {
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

/**
 * Render an element to an offscreen canvas positioned at its top-left corner,
 * suitable for `drawImage(canvas, element.x, element.y)`. Only safe for
 * non-rotated elements (rotation is applied at draw time, not baked in).
 * Opacity is intentionally NOT baked in: it is applied via `globalAlpha` at
 * draw time so callers can still observe it on the main context.
 */
function renderElementOffscreen(element: Element): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(element.w))
  canvas.height = Math.max(1, Math.ceil(element.h))
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  // Element drawn at its local origin; drawImage positions it at (x, y).
  // Opacity is applied at blit time in drawElements, not baked in here.
  drawElement(ctx, { ...element, x: 0, y: 0 })
  return canvas
}

/**
 * Draw the scene's elements in world coordinates (no grid, no overlay).
 * Shared by the frame renderer and the PNG exporter.
 *
 * When `viewport` is supplied, elements outside it are skipped (culling),
 * which is the main per-frame saving for dense scenes. Non-rotated elements
 * are also rendered to an offscreen cache once per edit and blitted on
 * subsequent pan/zoom frames so the canvas doesn't re-execute their shape
 * drawing code while the user navigates.
 *
 * Symbol elements are drawn directly: their image depends on async decode
 * state, so they are never served from the offscreen cache.
 */
export function drawElements(
  ctx: CanvasRenderingContext2D,
  elements: readonly Element[],
  viewport?: ViewportRect,
): void {
  noteElements(elements)
  for (const element of elements) {
    if (viewport !== undefined && !overlapsViewport(element, viewport)) continue
    if (element.rotation === 0 && element.type !== 'symbol') {
      // Non-rotated, non-symbol elements can be blitted from the cache.
      const cached = cachedCanvas(element)
      if (cached !== null) {
        ctx.save()
        ctx.globalAlpha = element.style.opacity
        ctx.drawImage(cached, element.x, element.y)
        ctx.restore()
        continue
      }
      // Cache miss: render once, store, then blit.
      const off = renderElementOffscreen(element)
      storeCanvas(element, off)
      ctx.save()
      ctx.globalAlpha = element.style.opacity
      ctx.drawImage(off, element.x, element.y)
      ctx.restore()
      continue
    }
    drawElementInto(ctx, element)
  }
}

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

  const viewport = viewportRect(camera, width, height, dpr)
  drawElements(ctx, scene.elements, viewport)

  drawOverlay(ctx, scene, camera, overlay)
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
      ctx.strokeRect(element.x - pad, element.y - pad, element.w + pad * 2, element.h + pad * 2)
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
