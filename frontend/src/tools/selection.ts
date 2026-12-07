import type { Element, Point } from '../engine/types'
import { createId } from '../engine/id'

/**
 * Selection logic (Phase 2.6): pure helpers for click/shift-click,
 * marquee (box) selection, moving selected elements, and groups.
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
 * Selection after clicking elements (`ids` is the hit element already
 * expanded to its group): replace, keep the current selection for a
 * plain press (so the press can drag it), or toggle with Shift.
 * Returns a new array (identity preserved when nothing changes).
 */
export function selectionAfterElementClick(
  current: string[],
  ids: string[],
  additive: boolean,
): string[] {
  if (ids.length === 0) return current
  if (additive) {
    const allSelected = ids.every((id) => current.includes(id))
    return allSelected ? current.filter((id) => !ids.includes(id)) : unionSelection(current, ids)
  }
  return current.includes(ids[0]) ? current : ids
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

/**
 * Expand `ids` with every member of the groups those elements belong
 * to. Result is in document order; returns `ids` untouched when nothing
 * is grouped.
 */
export function expandGroups(elements: Element[], ids: string[]): string[] {
  const wanted = new Set(ids)
  const groups = new Set<string>()
  for (const element of elements) {
    if (wanted.has(element.id) && element.groupId) groups.add(element.groupId)
  }
  if (groups.size === 0) return ids

  const expanded = new Set(ids)
  for (const element of elements) {
    if (element.groupId && groups.has(element.groupId)) expanded.add(element.id)
  }
  return elements.filter((element) => expanded.has(element.id)).map((element) => element.id)
}

/** Put the selection under one new group id (needs at least two elements). */
export function groupElements(elements: Element[], ids: string[]): Element[] {
  if (ids.length < 2) return elements
  const selected = new Set(ids)
  const groupId = createId()

  let changed = false
  const next = elements.map((element) => {
    if (!selected.has(element.id)) return element
    changed = true
    return { ...element, groupId }
  })
  return changed ? next : elements
}

/** Clear group membership on the selected elements. */
export function ungroupElements(elements: Element[], ids: string[]): Element[] {
  const selected = new Set(ids)

  let changed = false
  const next = elements.map((element) => {
    if (!selected.has(element.id) || !element.groupId) return element
    changed = true
    const copy = { ...element }
    delete copy.groupId
    return copy
  })
  return changed ? next : elements
}
