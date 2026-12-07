import type { Element, ElementOfType, ElementType, Point, Scene } from './types'

/**
 * Per-shape drawing and hit-testing handlers.
 *
 * Use method shorthand (not arrow-function properties) so handlers stay
 * bivariant across the `Element` union.
 */
export interface ShapeHandlers<T extends Element = Element> {
  /** Draw the element; the context is already in world coordinates. */
  draw(ctx: CanvasRenderingContext2D, element: T): void
  /** Is the world-space point inside the element? (pre-rotation coordinates) */
  hitTest(element: T, point: Point): boolean
}

const registry = new Map<ElementType, ShapeHandlers>()

export function registerShape<T extends ElementType>(
  type: T,
  handlers: ShapeHandlers<ElementOfType<T>>,
): void {
  registry.set(type, handlers as ShapeHandlers)
}

export function getShape(type: ElementType): ShapeHandlers {
  return registry.get(type) ?? fallbackShape
}

/** Test-only: drop all registered handlers. */
export function clearRegisteredShapes(): void {
  registry.clear()
}

/** Convert a world point to the element's unrotated local coordinates. */
export function toLocalCoordinates(element: Element, point: Point): Point {
  if (!element.rotation) return point

  const cx = element.x + element.w / 2
  const cy = element.y + element.h / 2
  const radians = (-element.rotation * Math.PI) / 180
  const dx = point.x - cx
  const dy = point.y - cy
  return {
    x: cx + dx * Math.cos(radians) - dy * Math.sin(radians),
    y: cy + dx * Math.sin(radians) + dy * Math.cos(radians),
  }
}

/** Axis-aligned bounding-box test — the base for every shape's hit test. */
export function bboxHitTest(element: Element, point: Point): boolean {
  return (
    point.x >= element.x &&
    point.x <= element.x + element.w &&
    point.y >= element.y &&
    point.y <= element.y + element.h
  )
}

export function drawElement(ctx: CanvasRenderingContext2D, element: Element): void {
  getShape(element.type).draw(ctx, element)
}

/** Hit test that accounts for element rotation. */
export function hitTestElement(element: Element, point: Point): boolean {
  const local = toLocalCoordinates(element, point)
  return getShape(element.type).hitTest(element, local)
}

/** Topmost element at the world point, or null. */
export function elementAtPoint(scene: Scene, point: Point): Element | null {
  for (let i = scene.elements.length - 1; i >= 0; i--) {
    const element = scene.elements[i]
    if (hitTestElement(element, point)) return element
  }
  return null
}

/**
 * Placeholder used until a shape registers its own handlers: draws the
 * bounding box plus the element type, and box hit testing.
 *
 * The renderer already wraps every element in save/restore, so state set
 * here (dashes, fonts) does not leak into the next element.
 */
const fallbackShape: ShapeHandlers = {
  draw(ctx, element) {
    ctx.strokeStyle = '#1e293b'
    ctx.lineWidth = 1
    ctx.setLineDash([4, 4])
    ctx.strokeRect(element.x, element.y, element.w, element.h)
    ctx.setLineDash([])
    ctx.fillStyle = '#64748b'
    ctx.font = '12px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(element.type, element.x + element.w / 2, element.y + element.h / 2)
  },
  hitTest: bboxHitTest,
}
