import { createId } from '../engine/id'
import type { ShapeHandlers } from '../engine/registry'
import { bboxHitTest } from '../engine/registry'
import type { Point, TextElement } from '../engine/types'
import { createDefaultStyle } from '../engine/types'
import { drawTextBlock, LINE_HEIGHT_FACTOR } from './label'

/** Estimated glyph width as a fraction of the font size (layout without a canvas). */
const CHAR_WIDTH_FACTOR = 0.55

/** Estimate the bounding box of a text block for a given font size. */
export function measureText(
  text: string,
  fontSize: number,
): { w: number; h: number } {
  const lines = text.length > 0 ? text.split('\n') : ['']
  const longest = Math.max(...lines.map((line) => line.length))
  return {
    w: Math.max(longest * fontSize * CHAR_WIDTH_FACTOR, fontSize),
    h: Math.max(lines.length, 1) * fontSize * LINE_HEIGHT_FACTOR,
  }
}

export function createText(at: Point, text = ''): TextElement {
  const fontSize = createDefaultStyle().fontSize
  return {
    id: createId(),
    type: 'text',
    x: at.x,
    y: at.y,
    ...measureText(text, fontSize),
    rotation: 0,
    style: createDefaultStyle(),
    text,
  }
}

export const text: ShapeHandlers<TextElement> = {
  draw(ctx, element) {
    drawTextBlock(ctx, element.text ?? '', element, element.style, 'top')
  },

  hitTest: bboxHitTest,
}
