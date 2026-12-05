import type { Style } from '../engine/types'

/** Line height as a multiple of the font size. */
export const LINE_HEIGHT_FACTOR = 1.4

/**
 * Draw a (possibly multi-line) text block inside `area`.
 *
 * `vertical` controls block placement: `'middle'` centres it in the area
 * (in-shape labels), `'top'` starts it at the area's top (text elements).
 * Assumes the caller (or the renderer wrapper) handles save/restore.
 */
export function drawTextBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  area: { x: number; y: number; w: number; h: number },
  style: Style,
  vertical: 'middle' | 'top',
): void {
  if (!text) return

  const lines = text.split('\n')
  const lineHeight = style.fontSize * LINE_HEIGHT_FACTOR

  ctx.font = `${style.fontSize}px ${style.fontFamily}`
  ctx.fillStyle = style.stroke
  ctx.textAlign = style.textAlign
  ctx.textBaseline = 'middle'

  const anchorX =
    style.textAlign === 'center'
      ? area.x + area.w / 2
      : style.textAlign === 'right'
        ? area.x + area.w
        : area.x

  const blockTop =
    vertical === 'middle'
      ? area.y + (area.h - lines.length * lineHeight) / 2
      : area.y

  lines.forEach((line, index) => {
    ctx.fillText(line, anchorX, blockTop + lineHeight * (index + 0.5))
  })
}

/** Draw the element's label centred inside its bounding box, if it has one. */
export function drawShapeLabel(
  ctx: CanvasRenderingContext2D,
  element: { x: number; y: number; w: number; h: number; text?: string; style: Style },
): void {
  if (!element.text) return
  drawTextBlock(ctx, element.text, element, element.style, 'middle')
}
