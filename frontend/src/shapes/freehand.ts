import { boundsOf, distanceToSegment } from '../engine/geometry'
import type { ShapeHandlers } from '../engine/registry'
import { createId } from '../engine/id'
import { createDefaultStyle, type FreehandElement, type Point } from '../engine/types'
import { STROKE_HIT_PADDING } from './line'
import { applyStroke } from './style'

export function createFreehand(points: Point[]): FreehandElement {
  return {
    id: createId(),
    type: 'freehand',
    ...boundsOf(points),
    rotation: 0,
    style: createDefaultStyle(),
    points,
  }
}

export const freehand: ShapeHandlers<FreehandElement> = {
  draw(ctx, element) {
    const [first, ...rest] = element.points
    if (!first) return
    applyStroke(ctx, element.style)

    ctx.beginPath()
    ctx.moveTo(first.x, first.y)
    for (const point of rest) ctx.lineTo(point.x, point.y)
    ctx.stroke()
  },

  hitTest(element, point) {
    const tolerance = element.style.strokeWidth / 2 + STROKE_HIT_PADDING
    const [first, ...rest] = element.points
    if (!first) return false
    if (element.points.length === 1) {
      return distanceToSegment(point, first, first) <= tolerance
    }

    let previous = first
    for (const next of rest) {
      if (distanceToSegment(point, previous, next) <= tolerance) return true
      previous = next
    }
    return false
  },
}
