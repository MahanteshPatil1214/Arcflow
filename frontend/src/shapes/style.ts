import type { Style } from '../engine/types'

/** Apply the element's stroke settings to the context. */
export function applyStroke(ctx: CanvasRenderingContext2D, style: Style): void {
  ctx.strokeStyle = style.stroke
  ctx.lineWidth = style.strokeWidth
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
}

/**
 * Apply the element's fill settings if it has a visible fill.
 * Returns whether the shape should be filled.
 */
export function applyFill(ctx: CanvasRenderingContext2D, style: Style): boolean {
  if (!style.fill || style.fill === 'none') return false
  ctx.fillStyle = style.fill
  return true
}
