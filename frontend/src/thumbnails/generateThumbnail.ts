/**
 * Dashboard thumbnails: a small PNG of the scene, produced by the same
 * drawing code the canvas and the PNG exporter use.
 *
 * Generation is best-effort — in an environment without a 2D canvas
 * (jsdom, older engines) it returns `null` and the dashboard falls back
 * to its placeholder.
 */

import { contentBounds, EXPORT_PADDING } from '../tools/export'
import { drawElements } from '../engine/renderer'
import type { Element } from '../engine/types'

/** Longest edge of a thumbnail, in pixels. */
export const THUMBNAIL_MAX_EDGE = 480

/** Above this element count the render is skipped (the canvas still saves). */
const THUMBNAIL_MAX_ELEMENTS = 500

export function generateThumbnail(elements: readonly Element[]): string | null {
  if (elements.length === 0 || elements.length > THUMBNAIL_MAX_ELEMENTS) return null

  try {
    const bounds = contentBounds(elements)
    const width = bounds.w + EXPORT_PADDING * 2
    const height = bounds.h + EXPORT_PADDING * 2
    // Never upscale: small diagrams stay small, big ones scale down so the
    // bitmap (and its data URL) stays within THUMBNAIL_MAX_EDGE.
    const scale = Math.min(1, THUMBNAIL_MAX_EDGE / Math.max(width, height))

    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))

    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    // world -> device: scale, then shift the padded bounds origin to (0, 0).
    ctx.setTransform(
      scale,
      0,
      0,
      scale,
      (-bounds.x + EXPORT_PADDING) * scale,
      (-bounds.y + EXPORT_PADDING) * scale,
    )
    drawElements(ctx, elements)

    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

/**
 * Render a scene to a high-resolution PNG data URL for PDF export.
 *
 * Returns the data URL and the intrinsic pixel dimensions, clamped so the
 * longest edge never exceeds MAX_EXPORT_EDGE (matching the backend limit).
 * Returns null when the canvas API is unavailable or the scene is empty.
 */
export function renderSceneToPng(
  elements: readonly Element[],
): { png: string; width: number; height: number } | null {
  if (elements.length === 0 || elements.length > THUMBNAIL_MAX_ELEMENTS) return null

  try {
    const bounds = contentBounds(elements)
    const width = bounds.w + EXPORT_PADDING * 2
    const height = bounds.h + EXPORT_PADDING * 2
    const scale = Math.min(1, THUMBNAIL_MAX_EDGE / Math.max(width, height))

    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))

    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(
      scale,
      0,
      0,
      scale,
      (-bounds.x + EXPORT_PADDING) * scale,
      (-bounds.y + EXPORT_PADDING) * scale,
    )
    drawElements(ctx, elements)

    return {
      png: canvas.toDataURL('image/png'),
      width: canvas.width,
      height: canvas.height,
    }
  } catch {
    return null
  }
}
