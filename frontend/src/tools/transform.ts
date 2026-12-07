import type { Element, Point } from '../engine/types'

/**
 * Resize/rotate handles and their geometry (Phase 2.2).
 *
 * Handle positions are in the element's *local* (unrotated) coordinates;
 * callers convert world → local with the element's rotation before using
 * `handleAt`, and the renderer re-applies the rotation when drawing them.
 */

/** Handle size in screen pixels. */
export const HANDLE_SIZE = 8
/** Hit slop around a handle in screen pixels. */
export const HANDLE_HIT = 11
/** Rotate handle distance above the top edge, in screen pixels. */
export const ROTATE_OFFSET = 26
/** Minimum element size (world units) while resizing. */
export const MIN_SIZE = 1

export type ResizeHandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

export const RESIZE_HANDLES: readonly ResizeHandleId[] = [
  'nw',
  'n',
  'ne',
  'e',
  'se',
  's',
  'sw',
  'w',
]

export interface HandlePoint {
  id: ResizeHandleId | 'rotate'
  x: number
  y: number
}

interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** Local positions of the eight resize handles plus the rotate handle. */
export function handlePoints(box: Box, zoom: number): HandlePoint[] {
  const { x, y, w, h } = box
  const points: HandlePoint[] = RESIZE_HANDLES.map((id) => ({
    id,
    x: x + (id.includes('w') ? 0 : id.includes('e') ? w : w / 2),
    y: y + (id.includes('n') ? 0 : id.includes('s') ? h : h / 2),
  }))
  points.push({ id: 'rotate', x: x + w / 2, y: y - ROTATE_OFFSET / zoom })
  return points
}

/** Which handle covers the local point, if any. */
export function handleAt(box: Box, local: Point, zoom: number): ResizeHandleId | 'rotate' | null {
  const half = HANDLE_HIT / zoom / 2
  for (const point of handlePoints(box, zoom)) {
    if (point.id === 'rotate') {
      if (Math.hypot(local.x - point.x, local.y - point.y) <= half) return 'rotate'
    } else if (Math.abs(local.x - point.x) <= half && Math.abs(local.y - point.y) <= half) {
      return point.id
    }
  }
  return null
}

/** Rescale stored geometry (`from`/`to`/`points`) from the old box to the new one. */
function scaleTo(element: Element, box: Box): Element {
  const sx = element.w === 0 ? 1 : box.w / element.w
  const sy = element.h === 0 ? 1 : box.h / element.h
  const map = (point: Point): Point => ({
    x: box.x + (point.x - element.x) * sx,
    y: box.y + (point.y - element.y) * sy,
  })

  switch (element.type) {
    case 'line':
    case 'arrow':
      return {
        ...element,
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        from: map(element.from),
        to: map(element.to),
      }
    case 'freehand':
      return {
        ...element,
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        points: element.points.map(map),
      }
    default:
      return { ...element, x: box.x, y: box.y, w: box.w, h: box.h }
  }
}

/**
 * Resize `element` by dragging `handle` to the local point. The side
 * opposite the handle stays fixed; sizes are clamped to `MIN_SIZE`.
 * Line/arrow/freehand geometry scales with the box.
 */
export function resizeElement(
  element: Element,
  handle: ResizeHandleId,
  local: Point,
): Element {
  let left = element.x
  let right = element.x + element.w
  let top = element.y
  let bottom = element.y + element.h

  if (handle === 'nw' || handle === 'w' || handle === 'sw') left = local.x
  if (handle === 'ne' || handle === 'e' || handle === 'se') right = local.x
  if (handle === 'nw' || handle === 'n' || handle === 'ne') top = local.y
  if (handle === 'sw' || handle === 's' || handle === 'se') bottom = local.y

  if (left > right - MIN_SIZE) {
    if (handle === 'nw' || handle === 'w' || handle === 'sw') left = right - MIN_SIZE
    else right = left + MIN_SIZE
  }
  if (top > bottom - MIN_SIZE) {
    if (handle === 'nw' || handle === 'n' || handle === 'ne') top = bottom - MIN_SIZE
    else bottom = top + MIN_SIZE
  }

  return scaleTo(element, { x: left, y: top, w: right - left, h: bottom - top })
}

/** Angle (radians) from `center` to `world`, for rotation tracking. */
export function angleAt(center: Point, world: Point): number {
  return Math.atan2(world.y - center.y, world.x - center.x)
}

/** Normalise degrees into [0, 360). */
export function normalizeAngle(degrees: number): number {
  return ((degrees % 360) + 360) % 360
}

/**
 * Rotate `element` (around `center`) to where the pointer now sits,
 * relative to the angle the drag started at.
 */
export function rotateElement(
  element: Element,
  center: Point,
  world: Point,
  startAngle: number,
): Element {
  const delta = (angleAt(center, world) - startAngle) * (180 / Math.PI)
  return { ...element, rotation: normalizeAngle(element.rotation + delta) }
}
