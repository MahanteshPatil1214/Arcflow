import { createId } from '../engine/id'
import { bboxHitTest, type ShapeHandlers } from '../engine/registry'
import type { Point, SymbolDefinition, SymbolElement } from '../engine/types'
import { createDefaultStyle } from '../engine/types'

/** Default bounding box for a freshly placed symbol (square, world units). */
export const SYMBOL_SIZE = 80

/* ------------------------------------------------------------------ */
/* Image cache                                                         */
/* ------------------------------------------------------------------ */

/**
 * SVG markup -> decoded image. Symbols are drawn with `drawImage`, which
 * needs the SVG rasterised as a `data:` URL image; decoding is async, so
 * the first frames may show the placeholder until the load completes.
 */
const images = new Map<string, HTMLImageElement>()

/** Fired once a symbol image finishes decoding, so the canvas can repaint. */
let loadListener: (() => void) | null = null

/** Register (or clear) the callback invoked when a symbol image loads. */
export function setSymbolLoadListener(listener: (() => void) | null): void {
  loadListener = listener
}

/** The cached image for `svg`, starting the decode on first use. */
export function symbolImage(svg: string): HTMLImageElement | null {
  const cached = images.get(svg)
  if (cached) return cached
  if (typeof Image === 'undefined') return null

  const image = new Image()
  image.onload = () => loadListener?.()
  // utf-8 + encodeURIComponent keeps '#' in colours out of the URL syntax.
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  images.set(svg, image)
  return image
}

/** Test-only: drop the decoded-image cache. */
export function clearSymbolImages(): void {
  images.clear()
}

/* ------------------------------------------------------------------ */
/* Symbol element                                                      */
/* ------------------------------------------------------------------ */

/** Create a symbol element whose top-left corner sits at `at`. */
export function createSymbol(
  definition: SymbolDefinition,
  at: Point,
  size: number = SYMBOL_SIZE,
): SymbolElement {
  return {
    id: createId(),
    type: 'symbol',
    symbolId: definition.id,
    svg: definition.svg,
    x: at.x,
    y: at.y,
    w: size,
    h: size,
    rotation: 0,
    style: createDefaultStyle(),
  }
}

export const symbol: ShapeHandlers<SymbolElement> = {
  draw(ctx, element) {
    const image = symbolImage(element.svg)
    if (image && image.complete && image.naturalWidth > 0) {
      ctx.drawImage(image, element.x, element.y, element.w, element.h)
      return
    }
    // Still decoding (or the SVG failed to rasterise): dashed outline.
    ctx.strokeStyle = '#94a3b8'
    ctx.lineWidth = 1
    ctx.setLineDash([4, 4])
    ctx.strokeRect(element.x, element.y, element.w, element.h)
    ctx.setLineDash([])
  },

  hitTest: bboxHitTest,
}
