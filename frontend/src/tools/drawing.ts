import { boundsOf, pathLength } from '../engine/geometry'
import type { Element, Point } from '../engine/types'
import { createArrow } from '../shapes/arrow'
import { createFreehand } from '../shapes/freehand'
import { createLine } from '../shapes/line'

/**
 * Drawing tools. `select` draws nothing; the shape tools create their
 * element while dragging. The full tool state machine (select, shape, pan,
 * text + toolbar) lands in Phase 1.7 and absorbs this module.
 */
export type DrawingTool = 'select' | 'line' | 'arrow' | 'freehand'

/** Smallest accepted drag length, in world units. */
const MIN_DRAG = 2
/** Minimum spacing between freehand points, in world units. */
export const FREEHAND_MIN_SPACING = 1

/** Begin a draft element for `tool` at the world point. */
export function createDraft(tool: DrawingTool, point: Point): Element | null {
  switch (tool) {
    case 'line':
      return createLine(point, point)
    case 'arrow':
      return createArrow(point, point)
    case 'freehand':
      return createFreehand([point])
    case 'select':
      return null
  }
}

/** Extend the draft towards the world point (mouse move while dragging). */
export function updateDraft(draft: Element | null, point: Point): Element | null {
  if (!draft) return null

  switch (draft.type) {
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
    default:
      return draft
  }
}

/** Return the draft if it is big enough to keep, otherwise null. */
export function commitDraft(draft: Element | null): Element | null {
  if (!draft) return null

  if (draft.type === 'line' || draft.type === 'arrow') {
    const length = Math.hypot(draft.to.x - draft.from.x, draft.to.y - draft.from.y)
    return length >= MIN_DRAG ? draft : null
  }
  if (draft.type === 'freehand') {
    return draft.points.length >= 2 && pathLength(draft.points) >= MIN_DRAG ? draft : null
  }
  return draft
}
