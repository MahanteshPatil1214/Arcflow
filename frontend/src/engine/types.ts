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
  'symbol',
] as const

export type ElementType = (typeof ELEMENT_TYPES)[number]

export interface Point {
  x: number
  y: number
}

/** Another browser's pointer over the scene, in world coordinates. */
export interface RemoteCursor {
  id: string
  name: string
  color: string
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

export interface RectangleElement extends BaseElement {
  type: 'rectangle'
}

export interface EllipseElement extends BaseElement {
  type: 'ellipse'
}

export interface DiamondElement extends BaseElement {
  type: 'diamond'
}

export interface LineElement extends BaseElement {
  type: 'line'
  from: Point
  to: Point
  /** Element the start point is bound to (connector follows it). */
  fromId?: string
  /** Element the end point is bound to. */
  toId?: string
}

export interface ArrowElement extends BaseElement {
  type: 'arrow'
  from: Point
  to: Point
  /** Element the start point is bound to (connector follows it). */
  fromId?: string
  /** Element the end point is bound to. */
  toId?: string
}

export interface FreehandElement extends BaseElement {
  type: 'freehand'
  points: Point[]
}

export interface TextElement extends BaseElement {
  type: 'text'
}

export interface SymbolElement extends BaseElement {
  type: 'symbol'
  /** Catalog id of the placed symbol (see `SymbolDefinition`). */
  symbolId: string
  /** The catalog entry's SVG markup, snapshotted so the scene is self-contained. */
  svg: string
}

export type BoxElement = RectangleElement | EllipseElement | DiamondElement

export type Element =
  | RectangleElement
  | EllipseElement
  | DiamondElement
  | LineElement
  | ArrowElement
  | FreehandElement
  | TextElement
  | SymbolElement

/** The element interface matching a specific `type` literal. */
export type ElementOfType<T extends ElementType> = Extract<Element, { type: T }>

/** The saved document: a plain JSON list of elements. */
export interface Scene {
  elements: Element[]
}

/**
 * Symbol library entry: standalone SVG markup plus search metadata.
 *
 * The `svg` value is a complete `<svg>…</svg>` document whose viewBox is
 * square (e.g. `0 0 24 24`), so a placed symbol always scales evenly.
 */
export interface SymbolDefinition {
  /** Stable id, e.g. `"flowchart/process"`. */
  id: string
  /** Display name shown in the library sidebar. */
  name: string
  /** Library section, e.g. `"Flowchart"` or `"AWS"`. */
  category: string
  /** Extra search terms beyond the name. */
  tags: string[]
  /** Complete SVG markup for the symbol. */
  svg: string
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
