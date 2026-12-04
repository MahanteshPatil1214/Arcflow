/**
 * Arcflow document model.
 *
 * The document is a plain JSON structure: a `Scene` holding a list of
 * `Element`s. Rendering, hit testing, exports and collaboration are all
 * derived from it.
 */

export const ELEMENT_TYPES = [
  'rectangle',
  'ellipse',
  'diamond',
  'line',
  'arrow',
  'freehand',
  'text',
] as const

export type ElementType = (typeof ELEMENT_TYPES)[number]

export interface Point {
  x: number
  y: number
}

export interface Style {
  stroke: string
  fill: string
  strokeWidth: number
  opacity: number
  fontFamily: string
  fontSize: number
  textAlign: 'left' | 'center' | 'right'
}

/** Fields shared by every element. */
export interface BaseElement {
  /** Unique id — see `createId()`. */
  id: string
  type: ElementType
  /** Bounding box in scene coordinates. */
  x: number
  y: number
  w: number
  h: number
  /** Clockwise rotation in degrees around the bounding box centre. */
  rotation: number
  style: Style
  /** Label text for shapes, content for text elements. */
  text?: string
  /** Optional group membership. */
  groupId?: string
}

/** Rectangle, ellipse and diamond: defined by their bounding box. */
export interface BoxElement extends BaseElement {
  type: 'rectangle' | 'ellipse' | 'diamond'
}

/** Line and arrow: defined by their two endpoints. */
export interface LineElement extends BaseElement {
  type: 'line' | 'arrow'
  from: Point
  to: Point
}

/** Freehand strokes: an arbitrary polyline. */
export interface FreehandElement extends BaseElement {
  type: 'freehand'
  points: Point[]
}

/** Text: a positioned text block (uses x/y/w/h as its box). */
export interface TextElement extends BaseElement {
  type: 'text'
}

export type Element = BoxElement | LineElement | FreehandElement | TextElement

/** The saved document: a plain JSON list of elements. */
export interface Scene {
  elements: Element[]
}

/** Fresh style object — always create a new one per element. */
export function createDefaultStyle(): Style {
  return {
    stroke: '#1e293b',
    fill: 'none',
    strokeWidth: 2,
    opacity: 1,
    fontFamily: 'system-ui, sans-serif',
    fontSize: 16,
    textAlign: 'center',
  }
}
