import { boundsOf, pathLength } from '../engine/geometry'
import { createId } from '../engine/id'
import type { BoxElement, Element, Point } from '../engine/types'
import { createDefaultStyle } from '../engine/types'
import { createArrow } from '../shapes/arrow'
import { createFreehand } from '../shapes/freehand'
import { createLine } from '../shapes/line'
import type { DrawingTool } from './state'

/**
 * Draft lifecycle for the shape tools: `createDraft` on pointer down,
 * `updateDraft` while dragging, `commitDraft` on pointer up. The text and
 * pan tools are handled by the Canvas itself; selection arrives in Phase 2.
 */

/** Smallest accepted drag length, in world units. */
const MIN_DRAG = 2
/** Minimum spacing between freehand points, in world units. */
export const FREEHAND_MIN_SPACING = 1

function createBox(type: BoxElement['type'], point: Point): BoxElement {
  const base = {
    id: createId(),
    x: point.x,
    y: point.y,
    w: 0,
    h: 0,
    rotation: 0,
    style: createDefaultStyle(),
  }
  switch (type) {
    case 'rectangle':
      return { ...base, type: 'rectangle' }
    case 'ellipse':
      return { ...base, type: 'ellipse' }
    case 'diamond':
      return { ...base, type: 'diamond' }
  }
}

/** Begin a draft element for `tool` at the world point. */
export function createDraft(tool: DrawingTool, point: Point): Element | null {
  switch (tool) {
    case 'rectangle':
    case 'ellipse':
    case 'diamond':
      return createBox(tool, point)
    case 'line':
      return createLine(point, point)
    case 'arrow':
      return createArrow(point, point)
    case 'freehand':
      return createFreehand([point])
  }
}

/**
 * Extend the draft towards the world point (mouse move while dragging).
 * `origin` is the pointer-down point: box shapes grow from it, so their
 * bounds stay non-negative while the drag can go in any direction.
 */
export function updateDraft(
  draft: Element | null,
  point: Point,
  origin: Point = point,
): Element | null {
  if (!draft) return null

  switch (draft.type) {
    case 'rectangle':
    case 'ellipse':
    case 'diamond':
      return {
        ...draft,
        x: Math.min(origin.x, point.x),
        y: Math.min(origin.y, point.y),
        w: Math.abs(point.x - origin.x),
        h: Math.abs(point.y - origin.y),
      }
    case 'line':
      return { ...draft, to: point, ...boundsOf([draft.from, point]) }
    case 'arrow':
      return { ...draft, to: point, ...boundsOf([draft.from, point]) }
    case 'freehand': {
      const last = draft.points[draft.points.length - 1]
      if (last && Math.hypot(point.x - last.x, point.y - last.y) < FREEHAND_MIN_SPACING) {
        return draft
      }
      const points = [...draft.points, point]
      return { ...draft, points, ...boundsOf(points) }
    }
    case 'text':
      return draft
    // Symbols are placed from the library, never dragged into existence.
    case 'symbol':
      return draft
  }
}

/** Return the draft if it is big enough to keep, otherwise null. */
export function commitDraft(draft: Element | null): Element | null {
  if (!draft) return null

  switch (draft.type) {
    case 'rectangle':
    case 'ellipse':
    case 'diamond':
      return draft.w >= MIN_DRAG && draft.h >= MIN_DRAG ? draft : null
    case 'line':
    case 'arrow':
      return Math.hypot(draft.to.x - draft.from.x, draft.to.y - draft.from.y) >= MIN_DRAG
        ? draft
        : null
    case 'freehand':
      return draft.points.length >= 2 && pathLength(draft.points) >= MIN_DRAG ? draft : null
    case 'text':
      return draft
    case 'symbol':
      return draft
  }
}
