import { drawShapeLabel } from './label'
import { bboxHitTest, type ShapeHandlers } from '../engine/registry'
import type { RectangleElement } from '../engine/types'
import { applyFill, applyStroke } from './style'

export const rectangle: ShapeHandlers<RectangleElement> = {
  draw(ctx, element) {
    const { style } = element
    if (applyFill(ctx, style)) {
      ctx.fillRect(element.x, element.y, element.w, element.h)
    }
    applyStroke(ctx, style)
    ctx.strokeRect(element.x, element.y, element.w, element.h)
    drawShapeLabel(ctx, element)
  },

  hitTest: bboxHitTest,
}
