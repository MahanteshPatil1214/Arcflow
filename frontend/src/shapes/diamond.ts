import type { ShapeHandlers } from '../engine/registry'
import type { DiamondElement } from '../engine/types'
import { drawShapeLabel } from './label'
import { applyFill, applyStroke } from './style'

export const diamond: ShapeHandlers<DiamondElement> = {
  draw(ctx, element) {
    const { style } = element
    const cx = element.x + element.w / 2
    const cy = element.y + element.h / 2

    ctx.beginPath()
    ctx.moveTo(cx, element.y)
    ctx.lineTo(element.x + element.w, cy)
    ctx.lineTo(cx, element.y + element.h)
    ctx.lineTo(element.x, cy)
    ctx.closePath()
    if (applyFill(ctx, style)) ctx.fill()
    applyStroke(ctx, style)
    ctx.stroke()
    drawShapeLabel(ctx, element)
  },

  hitTest(element, point) {
    const hw = element.w / 2
    const hh = element.h / 2
    if (hw === 0 || hh === 0) return false
    const dx = Math.abs(point.x - (element.x + hw))
    const dy = Math.abs(point.y - (element.y + hh))
    return dx / hw + dy / hh <= 1
  },
}
