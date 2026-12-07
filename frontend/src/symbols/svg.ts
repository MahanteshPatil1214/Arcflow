import type { SymbolDefinition } from '../engine/types'

/**
 * Shared SVG builders for the hand-drawn symbol sets: one 24x24 viewBox,
 * one stroke colour and one light fill so every library looks consistent
 * once scaled onto the canvas.
 */

export const BODY_FILL = '#f8fafc'
export const LINE = '#475569'
export const STROKE = 1.5

export const filled =
  `fill="${BODY_FILL}" stroke="${LINE}" stroke-width="${STROKE}" stroke-linejoin="round"`

export const outline =
  `fill="none" stroke="${LINE}" stroke-width="${STROKE}" stroke-linejoin="round"`

/** Solid shape with a dashed stroke (derived / dashed notation). */
export const dashed = `${filled} stroke-dasharray="3 2"`

/** Wrap shape markup in a standalone 24x24 SVG document. */
export const svg = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`

export const rect = (
  x: number,
  y: number,
  w: number,
  h: number,
  rx = 0,
  attrs: string = filled,
): string => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" ${attrs}/>`

export const polygon = (points: string, attrs: string = filled): string =>
  `<polygon points="${points}" ${attrs}/>`

export const ellipse = (
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  attrs: string = filled,
): string => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${attrs}/>`

export const circle = (cx: number, cy: number, r: number, attrs: string = filled): string =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" ${attrs}/>`

export const path = (d: string, attrs: string = outline): string =>
  `<path d="${d}" ${attrs}/>`

/** A catalog entry: `id` becomes `${prefixFor(category)}/${slug}`. */
export function define(
  category: string,
  prefix: string,
  name: string,
  slug: string,
  tags: string[],
  body: string,
): SymbolDefinition {
  return {
    id: `${prefix}/${slug}`,
    name,
    category,
    tags,
    svg: svg(body),
  }
}

/**
 * A colour scheme for one set: the cloud/architecture sets use their own
 * fill and stroke colours on the shared grid, so every glyph of a vendor
 * section reads as one family.
 */
export function palette(fill: string, line: string) {
  const attrs = `fill="${fill}" stroke="${line}" stroke-width="${STROKE}" stroke-linejoin="round"`
  const stroke = `fill="none" stroke="${line}" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round"`
  return {
    attrs,
    stroke,
    rect: (x: number, y: number, w: number, h: number, rx = 0) => rect(x, y, w, h, rx, attrs),
    polygon: (points: string) => polygon(points, attrs),
    ellipse: (cx: number, cy: number, rx: number, ry: number) => ellipse(cx, cy, rx, ry, attrs),
    circle: (cx: number, cy: number, r: number) => circle(cx, cy, r, attrs),
    /** Line-only path (limbs, borders, connectors). */
    path: (d: string) => path(d, stroke),
    /** Path that carries the fill (solid bodies). */
    solid: (d: string) => path(d, attrs),
  }
}
