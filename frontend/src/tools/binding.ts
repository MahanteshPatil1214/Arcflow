import { boundsOf } from '../engine/geometry'
import { hitTestElement, toLocalCoordinates } from '../engine/registry'
import type { ArrowElement, Element, LineElement, Point } from '../engine/types'

/**
 * Bound connectors (Phase 2.4): a line/arrow endpoint can attach to the
 * edge of a shape, and re-attaches whenever the shape moves or resizes.
 */

/** A line or arrow — the connector element types. */
export type Connector = LineElement | ArrowElement

export function isConnector(element: Element): element is Connector {
  return element.type === 'line' || element.type === 'arrow'
}

/** Shapes (and text) accept bindings; connectors and freehand strokes do not. */
function isBindTarget(element: Element): boolean {
  return !isConnector(element) && element.type !== 'freehand'
}

function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y
}

/**
 * Point where the ray from the element's centre towards `toward` exits
 * its bounding box (rotation-aware). Used to park connector endpoints on
 * a shape's border instead of its centre.
 */
export function edgePoint(element: Element, toward: Point): Point {
  const cx = element.x + element.w / 2
  const cy = element.y + element.h / 2
  const local = toLocalCoordinates(element, toward)
  const dx = local.x - cx
  const dy = local.y - cy
  if (dx === 0 && dy === 0) return { x: cx, y: cy }

  const halfW = element.w / 2
  const halfH = element.h / 2
  const sx = dx === 0 ? Infinity : halfW / Math.abs(dx)
  const sy = dy === 0 ? Infinity : halfH / Math.abs(dy)
  const scale = Math.min(sx, sy)
  const localEdge = { x: cx + dx * scale, y: cy + dy * scale }

  if (!element.rotation) return localEdge

  // Rotate the local edge point back into world coordinates.
  const radians = (element.rotation * Math.PI) / 180
  const rx = localEdge.x - cx
  const ry = localEdge.y - cy
  return {
    x: cx + rx * Math.cos(radians) - ry * Math.sin(radians),
    y: cy + rx * Math.sin(radians) + ry * Math.cos(radians),
  }
}

/** Topmost bindable shape at the world point, or null. */
function targetAt(elements: Element[], point: Point): Element | null {
  for (let i = elements.length - 1; i >= 0; i--) {
    const element = elements[i]
    if (isBindTarget(element) && hitTestElement(element, point)) return element
  }
  return null
}

/**
 * Attach a freshly drawn connector's endpoints to the shapes under them.
 * Bound endpoints snap onto the shape's border. Returns the same object
 * when nothing binds.
 */
export function bindEndpoints(connector: Connector, elements: Element[]): Connector {
  const startTarget = targetAt(elements, connector.from)
  const endTarget = targetAt(elements, connector.to)

  let from = connector.from
  let to = connector.to
  const fromId = startTarget ? startTarget.id : connector.fromId
  const toId = endTarget ? endTarget.id : connector.toId
  if (startTarget) from = edgePoint(startTarget, connector.to)
  if (endTarget) to = edgePoint(endTarget, from)

  if (
    fromId === connector.fromId &&
    toId === connector.toId &&
    samePoint(from, connector.from) &&
    samePoint(to, connector.to)
  ) {
    return connector
  }
  return { ...connector, from, to, fromId, toId, ...boundsOf([from, to]) }
}

/**
 * Re-resolve every bound endpoint against the current elements — call
 * after any geometry change so connectors follow their shapes. Bindings
 * whose target disappeared are dropped (the endpoint keeps its position).
 *
 * Returns the input array when nothing changed.
 */
export function resolveBindings(elements: Element[]): Element[] {
  const byId = new Map(elements.map((element) => [element.id, element]))
  let changed = false

  const next = elements.map((element) => {
    if (!isConnector(element)) return element

    let { from, to, fromId, toId } = element

    const targetFrom = fromId ? byId.get(fromId) : undefined
    if (fromId && (!targetFrom || !isBindTarget(targetFrom))) fromId = undefined
    const targetTo = toId ? byId.get(toId) : undefined
    if (toId && (!targetTo || !isBindTarget(targetTo))) toId = undefined

    if (fromId && targetFrom) from = edgePoint(targetFrom, to)
    if (toId && targetTo) to = edgePoint(targetTo, from)

    if (
      fromId === element.fromId &&
      toId === element.toId &&
      samePoint(from, element.from) &&
      samePoint(to, element.to)
    ) {
      return element
    }

    changed = true
    return { ...element, from, to, fromId, toId, ...boundsOf([from, to]) }
  })

  return changed ? next : elements
}
