import type { ShapeHandlers } from '../engine/registry'
import type { EllipseElement } from '../engine/types'
import { drawShapeLabel } from './label'
import { applyFill, applyStroke } from './style'

export const ellipse: ShapeHandlers<EllipseElement> = {
  draw(ctx, element) {
    const { style } = element
    const cx = element.x + element.w / 2
    const cy = element.y + element.h / 2
    const rx = element.w / 2
    const ry = element.h / 2

    ctx.beginPath()
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
    if (applyFill(ctx, style)) ctx.fill()
    applyStroke(ctx, style)
    ctx.stroke()
    drawShapeLabel(ctx, element)
  },

  hitTest(element, point) {
    const rx = element.w / 2
    const ry = element.h / 2
    if (rx === 0 || ry === 0) return false
    const dx = (point.x - (element.x + element.w / 2)) / rx
    const dy = (point.y - (element.y + element.h / 2)) / ry
    return dx * dx + dy * dy <= 1
  },
}
