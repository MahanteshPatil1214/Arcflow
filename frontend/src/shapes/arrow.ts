import { boundsOf, distanceToSegment } from '../engine/geometry'
import type { ShapeHandlers } from '../engine/registry'
import { createId } from '../engine/id'
import { createDefaultStyle, type ArrowElement, type Point } from '../engine/types'
import { drawSegment, STROKE_HIT_PADDING } from './line'
import { applyStroke } from './style'

/** Arrowhead opening angle (radians) from the shaft. */
const HEAD_ANGLE = 0.45

export function createArrow(from: Point, to: Point): ArrowElement {
  return {
    id: createId(),
    type: 'arrow',
    ...boundsOf([from, to]),
    rotation: 0,
    style: createDefaultStyle(),
    from,
    to,
  }
}

/**
 * The three arrowhead points: left barb, tip, right barb.
 * Shared by the canvas draw pass and the SVG export.
 */
export function arrowHeadPoints(
  from: Point,
  to: Point,
  strokeWidth: number,
): [Point, Point, Point] {
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  const headLength = 10 + strokeWidth * 2
  return [
    {
      x: to.x - headLength * Math.cos(angle - HEAD_ANGLE),
      y: to.y - headLength * Math.sin(angle - HEAD_ANGLE),
    },
    { x: to.x, y: to.y },
    {
      x: to.x - headLength * Math.cos(angle + HEAD_ANGLE),
      y: to.y - headLength * Math.sin(angle + HEAD_ANGLE),
    },
  ]
}

export const arrow: ShapeHandlers<ArrowElement> = {
  draw(ctx, element) {
    const { from, to, style } = element
    applyStroke(ctx, style)

    drawSegment(ctx, from, to)

    const [leftBarb, tip, rightBarb] = arrowHeadPoints(from, to, style.strokeWidth)
    ctx.beginPath()
    ctx.moveTo(leftBarb.x, leftBarb.y)
    ctx.lineTo(tip.x, tip.y)
    ctx.lineTo(rightBarb.x, rightBarb.y)
    ctx.stroke()
  },

  hitTest(element, point) {
    const tolerance = element.style.strokeWidth / 2 + STROKE_HIT_PADDING
    return distanceToSegment(point, element.from, element.to) <= tolerance
  },
}
