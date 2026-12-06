import type { Element, Point } from '../engine/types'

/**
 * Selection logic (Phase 2.1): pure helpers for click/shift-click,
 * marquee (box) selection and moving selected elements.
 */

/** Axis-aligned box in world coordinates. */
export interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** A box built from a drag between two points, corners normalised. */
export function normalizeBox(a: Point, b: Point): Box {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y),
  }
}

/**
 * Selection after clicking an element: replace, or toggle with Shift.
 * Returns a new array (identity preserved when nothing changes).
 */
export function selectionAfterElementClick(
  current: string[],
  id: string,
  additive: boolean,
): string[] {
  if (!additive) return current.length === 1 && current[0] === id ? current : [id]
  return current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
}

/** Selection after clicking empty canvas: clear, or keep with Shift. */
export function selectionAfterEmptyClick(current: string[], additive: boolean): string[] {
  return additive ? current : []
}

/** Union of two id lists (order: existing first, then new). */
export function unionSelection(current: string[], added: string[]): string[] {
  const result = [...current]
  for (const id of added) {
    if (!result.includes(id)) result.push(id)
  }
  return result
}

/**
 * Ids of elements whose bounding box intersects the (normalised) box.
 * Inclusive so zero-height/width elements (flat lines) still match.
 */
export function idsInBox(elements: Element[], box: Box): string[] {
  const ids: string[] = []
  for (const element of elements) {
    const intersects =
      element.x <= box.x + box.w &&
      element.x + element.w >= box.x &&
      element.y <= box.y + box.h &&
      element.y + element.h >= box.y
    if (intersects) ids.push(element.id)
  }
  return ids
}

/**
 * Move the selected elements by a world-space delta. Geometry stored on
 * the element (`from`/`to`/`points`) moves with the bounding box.
 */
export function moveElements(
  elements: Element[],
  ids: string[],
  delta: Point,
): Element[] {
  if (delta.x === 0 && delta.y === 0) return elements
  const selected = new Set(ids)

  return elements.map((element) => {
    if (!selected.has(element.id)) return element
    const moved: Element = {
      ...element,
      x: element.x + delta.x,
      y: element.y + delta.y,
    }
    switch (element.type) {
      case 'line':
      case 'arrow':
        return {
          ...moved,
          from: { x: element.from.x + delta.x, y: element.from.y + delta.y },
          to: { x: element.to.x + delta.x, y: element.to.y + delta.y },
        }
      case 'freehand':
        return {
          ...moved,
          points: element.points.map((point) => ({
            x: point.x + delta.x,
            y: point.y + delta.y,
          })),
        }
      default:
        return moved
    }
  })
}
