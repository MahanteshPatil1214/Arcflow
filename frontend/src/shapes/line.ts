import { boundsOf, distanceToSegment } from '../engine/geometry'
import type { ShapeHandlers } from '../engine/registry'
import { createId } from '../engine/id'
import { createDefaultStyle, type LineElement, type Point } from '../engine/types'
import { applyStroke } from './style'

export function createLine(from: Point, to: Point): LineElement {
  return {
    id: createId(),
    type: 'line',
    ...boundsOf([from, to]),
    rotation: 0,
    style: createDefaultStyle(),
    from,
    to,
  }
}

/** Stroke a single segment; shared by line and arrow. */
export function drawSegment(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
): void {
  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.lineTo(to.x, to.y)
  ctx.stroke()
}

/** Extra reach of hit testing around a stroke, in world units. */
export const STROKE_HIT_PADDING = 4

export const line: ShapeHandlers<LineElement> = {
  draw(ctx, element) {
    applyStroke(ctx, element.style)
    drawSegment(ctx, element.from, element.to)
  },

  hitTest(element, point) {
    const tolerance = element.style.strokeWidth / 2 + STROKE_HIT_PADDING
    return distanceToSegment(point, element.from, element.to) <= tolerance
  },
}
