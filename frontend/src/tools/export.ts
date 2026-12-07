import { createId } from '../engine/id'
import { drawElements } from '../engine/renderer'
import {
  ELEMENT_TYPES,
  createDefaultStyle,
  type Element,
  type ElementType,
  type Point,
  type Style,
} from '../engine/types'
import { arrowHeadPoints } from '../shapes/arrow'
import { LINE_HEIGHT_FACTOR } from '../shapes/label'

/**
 * Import/export (Phase 2.7): the document is a plain JSON list of
 * elements, so save/load is `JSON.stringify` plus validation. SVG and
 * PNG exports are derived from the same element list.
 */

export interface Bounds {
  x: number
  y: number
  w: number
  h: number
}

/** Padding around the content in PNG/SVG exports, in world units. */
export const EXPORT_PADDING = 16
/** Device pixels per world unit in PNG exports. */
export const PNG_SCALE = 2

/** Round a coordinate to two decimals to keep export markup tidy. */
function fmt(value: number): number {
  return Math.round(value * 100) / 100
}

/** Escape XML text/attribute content. */
function escapeXML(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** The element's bounding box corners, expanded for rotation. */
function elementCorners(element: Element): Point[] {
  const { x, y, w, h } = element
  const corners: Point[] = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ]
  if (!element.rotation) return corners

  const cx = x + w / 2
  const cy = y + h / 2
  const radians = (element.rotation * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  return corners.map((corner) => {
    const dx = corner.x - cx
    const dy = corner.y - cy
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos }
  })
}

/** Union of the (rotation-aware) bounding boxes; empty for no elements. */
export function contentBounds(elements: readonly Element[]): Bounds {
  if (elements.length === 0) return { x: 0, y: 0, w: 0, h: 0 }

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const element of elements) {
    for (const corner of elementCorners(element)) {
      minX = Math.min(minX, corner.x)
      minY = Math.min(minY, corner.y)
      maxX = Math.max(maxX, corner.x)
      maxY = Math.max(maxY, corner.y)
    }
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

/** Content bounds plus `EXPORT_PADDING` on every side (min 1x1). */
function paddedBounds(elements: readonly Element[]): Bounds {
  if (elements.length === 0) return { x: 0, y: 0, w: 1, h: 1 }
  const bounds = contentBounds(elements)
  return {
    x: bounds.x - EXPORT_PADDING,
    y: bounds.y - EXPORT_PADDING,
    w: bounds.w + EXPORT_PADDING * 2,
    h: bounds.h + EXPORT_PADDING * 2,
  }
}

/* ------------------------------------------------------------------ */
/* JSON                                                                */
/* ------------------------------------------------------------------ */

/** Serialize the scene as pretty-printed JSON (a plain element list). */
export function exportJSON(elements: readonly Element[]): string {
  return JSON.stringify(elements, null, 2)
}

function isElementType(value: string): value is ElementType {
  return (ELEMENT_TYPES as readonly string[]).includes(value)
}

function requireNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number`)
  }
  return value
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${label} must be a string`)
  }
  return value
}

function requirePoint(value: unknown, label: string): Point {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${label} must be a point {x, y}`)
  }
  const point = value as Record<string, unknown>
  return {
    x: requireNumber(point.x, `${label}.x`),
    y: requireNumber(point.y, `${label}.y`),
  }
}

function validateStyle(value: unknown, label: string): Style {
  const defaults = createDefaultStyle()
  if (value === undefined || value === null) return defaults
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object`)
  }
  const raw = value as Record<string, unknown>
  const style: Style = { ...defaults }

  if (raw.stroke !== undefined) style.stroke = requireString(raw.stroke, `${label}.stroke`)
  if (raw.fill !== undefined) style.fill = requireString(raw.fill, `${label}.fill`)
  if (raw.fontFamily !== undefined) {
    style.fontFamily = requireString(raw.fontFamily, `${label}.fontFamily`)
  }
  if (raw.strokeWidth !== undefined) {
    style.strokeWidth = requireNumber(raw.strokeWidth, `${label}.strokeWidth`)
  }
  if (raw.fontSize !== undefined) style.fontSize = requireNumber(raw.fontSize, `${label}.fontSize`)
  if (raw.opacity !== undefined) style.opacity = requireNumber(raw.opacity, `${label}.opacity`)
  if (raw.textAlign !== undefined) {
    if (raw.textAlign !== 'left' && raw.textAlign !== 'center' && raw.textAlign !== 'right') {
      throw new Error(`${label}.textAlign must be "left", "center" or "right"`)
    }
    style.textAlign = raw.textAlign
  }
  return style
}

function parseElement(value: unknown, index: number): Element {
  const at = (message: string) => `Element ${index}: ${message}`
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(at('must be an object'))
  }
  const raw = value as Record<string, unknown>

  if (typeof raw.type !== 'string' || !isElementType(raw.type)) {
    throw new Error(at(`unknown type "${String(raw.type)}"`))
  }
  const id = typeof raw.id === 'string' && raw.id.length > 0 ? raw.id : createId()
  const x = requireNumber(raw.x, at('x'))
  const y = requireNumber(raw.y, at('y'))
  const w = requireNumber(raw.w, at('w'))
  const h = requireNumber(raw.h, at('h'))
  const rotation = raw.rotation === undefined ? 0 : requireNumber(raw.rotation, at('rotation'))
  const style = validateStyle(raw.style, at('style'))

  const optional: { text?: string; groupId?: string } = {}
  if (raw.text !== undefined) optional.text = requireString(raw.text, at('text'))
  if (raw.groupId !== undefined) optional.groupId = requireString(raw.groupId, at('groupId'))
  const base = { id, x, y, w, h, rotation, style, ...optional }

  switch (raw.type) {
    case 'line':
    case 'arrow': {
      const from = requirePoint(raw.from, at('from'))
      const to = requirePoint(raw.to, at('to'))
      const binding: { fromId?: string; toId?: string } = {}
      if (raw.fromId !== undefined) binding.fromId = requireString(raw.fromId, at('fromId'))
      if (raw.toId !== undefined) binding.toId = requireString(raw.toId, at('toId'))
      if (raw.type === 'line') return { ...base, type: 'line', from, to, ...binding }
      return { ...base, type: 'arrow', from, to, ...binding }
    }
    case 'freehand': {
      if (!Array.isArray(raw.points)) throw new Error(at('points must be an array'))
      const points = raw.points.map((point, pointIndex) =>
        requirePoint(point, at(`points[${pointIndex}]`)),
      )
      return { ...base, type: 'freehand', points }
    }
    case 'rectangle':
      return { ...base, type: 'rectangle' }
    case 'ellipse':
      return { ...base, type: 'ellipse' }
    case 'diamond':
      return { ...base, type: 'diamond' }
    case 'text':
      return { ...base, type: 'text' }
    case 'symbol': {
      const symbolId = requireString(raw.symbolId, at('symbolId'))
      const svg = requireString(raw.svg, at('svg'))
      return { ...base, type: 'symbol', symbolId, svg }
    }
    default:
      throw new Error(at(`unknown type "${String(raw.type)}"`))
  }
}

/**
 * Parse a JSON document (a plain element list) into elements.
 * Throws `Error` with a descriptive message on invalid input; ids are
 * kept as exported, missing optional fields fall back to defaults.
 */
export function importJSON(text: string): Element[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('Invalid JSON: the file could not be parsed')
  }
  if (!Array.isArray(data)) {
    throw new Error('Invalid document: expected a JSON list of elements')
  }
  return data.map((entry, index) => parseElement(entry, index))
}

/* ------------------------------------------------------------------ */
/* SVG                                                                 */
/* ------------------------------------------------------------------ */

/** Stroke presentation shared by stroked SVG shapes. */
function strokeAttrs(style: Style): string {
  return (
    `stroke="${escapeXML(style.stroke)}" stroke-width="${fmt(style.strokeWidth)}"` +
    ' stroke-linecap="round" stroke-linejoin="round"'
  )
}

function fillAttr(style: Style): string {
  const fill = style.fill && style.fill !== 'none' ? style.fill : 'none'
  return `fill="${escapeXML(fill)}"`
}

/**
 * Multi-line text as SVG `<text>`/`<tspan>`s, mirroring the canvas
 * text layout (line height, alignment, vertical placement).
 */
function textBlockSVG(
  text: string,
  area: { x: number; y: number; w: number; h: number },
  style: Style,
  vertical: 'middle' | 'top',
): string {
  if (!text) return ''

  const lines = text.split('\n')
  const lineHeight = style.fontSize * LINE_HEIGHT_FACTOR
  const anchorX =
    style.textAlign === 'center'
      ? area.x + area.w / 2
      : style.textAlign === 'right'
        ? area.x + area.w
        : area.x
  const textAnchor = style.textAlign === 'center' ? 'middle' : style.textAlign === 'right' ? 'end' : 'start'
  const blockTop =
    vertical === 'middle' ? area.y + (area.h - lines.length * lineHeight) / 2 : area.y

  const tspans = lines
    .map(
      (line, index) =>
        `<tspan x="${fmt(anchorX)}" y="${fmt(blockTop + lineHeight * (index + 0.5))}">` +
        `${escapeXML(line)}</tspan>`,
    )
    .join('')

  return (
    `<text font-family="${escapeXML(style.fontFamily)}" font-size="${fmt(style.fontSize)}"` +
    ` fill="${escapeXML(style.stroke)}" text-anchor="${textAnchor}"` +
    ` dominant-baseline="central">${tspans}</text>`
  )
}

/** Nest a standalone `<svg>` document inside the element's bounding box. */
function nestSVG(svg: string, box: { x: number; y: number; w: number; h: number }): string {
  const attrs =
    ` x="${fmt(box.x)}" y="${fmt(box.y)}"` +
    ` width="${fmt(box.w)}" height="${fmt(box.h)}"`
  // The stored markup has a square viewBox, so width/height scale it evenly.
  return svg.replace(/<svg\b/, (tag) => tag + attrs)
}

/** The unrotated SVG markup for one element (no wrapper group). */
function elementBodySVG(element: Element): string {
  const { style } = element
  let body: string

  switch (element.type) {
    case 'rectangle':
      body =
        `<rect x="${fmt(element.x)}" y="${fmt(element.y)}"` +
        ` width="${fmt(element.w)}" height="${fmt(element.h)}"` +
        ` ${fillAttr(style)} ${strokeAttrs(style)}/>`
      break
    case 'ellipse':
      body =
        `<ellipse cx="${fmt(element.x + element.w / 2)}" cy="${fmt(element.y + element.h / 2)}"` +
        ` rx="${fmt(element.w / 2)}" ry="${fmt(element.h / 2)}"` +
        ` ${fillAttr(style)} ${strokeAttrs(style)}/>`
      break
    case 'diamond': {
      const cx = element.x + element.w / 2
      const cy = element.y + element.h / 2
      const points =
        `${fmt(cx)},${fmt(element.y)} ${fmt(element.x + element.w)},${fmt(cy)} ` +
        `${fmt(cx)},${fmt(element.y + element.h)} ${fmt(element.x)},${fmt(cy)}`
      body = `<polygon points="${points}" ${fillAttr(style)} ${strokeAttrs(style)}/>`
      break
    }
    case 'line':
      body =
        `<line x1="${fmt(element.from.x)}" y1="${fmt(element.from.y)}"` +
        ` x2="${fmt(element.to.x)}" y2="${fmt(element.to.y)}"` +
        ` fill="none" ${strokeAttrs(style)}/>`
      break
    case 'arrow': {
      const [leftBarb, tip, rightBarb] = arrowHeadPoints(
        element.from,
        element.to,
        style.strokeWidth,
      )
      const head =
        `${fmt(leftBarb.x)},${fmt(leftBarb.y)} ${fmt(tip.x)},${fmt(tip.y)} ` +
        `${fmt(rightBarb.x)},${fmt(rightBarb.y)}`
      body =
        `<line x1="${fmt(element.from.x)}" y1="${fmt(element.from.y)}"` +
        ` x2="${fmt(element.to.x)}" y2="${fmt(element.to.y)}"` +
        ` fill="none" ${strokeAttrs(style)}/>` +
        `<polyline points="${head}" fill="none" ${strokeAttrs(style)}/>`
      break
    }
    case 'freehand': {
      const points = element.points.map((point) => `${fmt(point.x)},${fmt(point.y)}`).join(' ')
      body = `<polyline points="${points}" fill="none" ${strokeAttrs(style)}/>`
      break
    }
    case 'text':
      body = textBlockSVG(element.text ?? '', element, style, 'top')
      break
    case 'symbol':
      body = nestSVG(element.svg, element)
      break
  }

  // In-shape labels (boxes only, like the canvas draw pass).
  if (
    (element.type === 'rectangle' || element.type === 'ellipse' || element.type === 'diamond') &&
    element.text
  ) {
    body += textBlockSVG(element.text, element, style, 'middle')
  }
  return body
}

/** One element as SVG: body plus rotation/opacity wrapper when needed. */
function elementToSVG(element: Element): string {
  const body = elementBodySVG(element)
  const attrs: string[] = []
  if (element.rotation) {
    const cx = element.x + element.w / 2
    const cy = element.y + element.h / 2
    attrs.push(`transform="rotate(${fmt(element.rotation)} ${fmt(cx)} ${fmt(cy)})"`)
  }
  if (element.style.opacity !== 1) {
    attrs.push(`opacity="${fmt(element.style.opacity)}"`)
  }
  if (attrs.length === 0) return body
  return `<g ${attrs.join(' ')}>${body}</g>`
}

/** The scene as a standalone SVG document sized to the padded bounds. */
export function exportSVG(elements: readonly Element[]): string {
  const bounds = paddedBounds(elements)
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(bounds.w)}" height="${fmt(bounds.h)}"` +
      ` viewBox="${fmt(bounds.x)} ${fmt(bounds.y)} ${fmt(bounds.w)} ${fmt(bounds.h)}">`,
    `<rect x="${fmt(bounds.x)}" y="${fmt(bounds.y)}" width="${fmt(bounds.w)}"` +
      ` height="${fmt(bounds.h)}" fill="#ffffff"/>`,
    ...elements.map(elementToSVG),
    '</svg>',
  ]
  return parts.join('\n')
}

/* ------------------------------------------------------------------ */
/* PNG                                                                 */
/* ------------------------------------------------------------------ */

/**
 * Render the scene onto an offscreen canvas and return a PNG data URL.
 * White background, content fitted with `EXPORT_PADDING`, supersampled
 * by `PNG_SCALE`. Throws when no 2D context is available.
 */
export function exportPNG(
  elements: readonly Element[],
  scale: number = PNG_SCALE,
): string {
  const bounds = paddedBounds(elements)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bounds.w * scale))
  canvas.height = Math.max(1, Math.round(bounds.h * scale))

  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('PNG export is not available: no 2D canvas context')

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  // world -> device: scale, then shift the padded origin to (0, 0).
  ctx.setTransform(scale, 0, 0, scale, -bounds.x * scale, -bounds.y * scale)
  drawElements(ctx, elements)

  return canvas.toDataURL('image/png')
}

/* ------------------------------------------------------------------ */
/* Downloads                                                           */
/* ------------------------------------------------------------------ */

/** Trigger a browser download for a blob via a temporary anchor. */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

/** Trigger a browser download from an existing data URL. */
export function downloadDataURL(filename: string, dataURL: string): void {
  const anchor = document.createElement('a')
  anchor.href = dataURL
  anchor.download = filename
  anchor.click()
}
