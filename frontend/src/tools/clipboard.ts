import { createId } from '../engine/id'
import type { Element, Point } from '../engine/types'
import { isConnector } from './binding'
import { GRID_SIZE } from './snap'

/**
 * Internal clipboard (Phase 2.6): copies are deep-cloned with fresh ids
 * when pasted, so the copy never aliases the original scene.
 */

/** Paste/duplicate offset: one grid step. */
export const PASTE_OFFSET = GRID_SIZE

/**
 * Deep-copy `elements` moved by `offset`:
 * - every element gets a fresh id;
 * - group membership is preserved but the copied set gets a *new* group id;
 * - connector bindings to other copied elements are remapped, bindings to
 *   elements outside the copy are kept as-is.
 */
export function cloneElements(elements: Element[], offset: Point): Element[] {
  const idMap = new Map<string, string>()
  for (const element of elements) idMap.set(element.id, createId())

  const groupMap = new Map<string, string>()
  const newGroupId = (id: string): string => {
    const existing = groupMap.get(id)
    if (existing) return existing
    const created = createId()
    groupMap.set(id, created)
    return created
  }

  const mapPoint = (point: Point): Point => ({
    x: point.x + offset.x,
    y: point.y + offset.y,
  })
  const mapBinding = (id: string | undefined): string | undefined =>
    id && idMap.has(id) ? idMap.get(id) : id

  return elements.map((element) => {
    const moved: Element = {
      ...element,
      id: idMap.get(element.id) as string,
      x: element.x + offset.x,
      y: element.y + offset.y,
      style: { ...element.style },
    }
    const withGroup: Element = element.groupId
      ? { ...moved, groupId: newGroupId(element.groupId) }
      : moved

    if (!isConnector(withGroup)) {
      return withGroup.type === 'freehand'
        ? { ...withGroup, points: withGroup.points.map(mapPoint) }
        : withGroup
    }
    return {
      ...withGroup,
      from: mapPoint(withGroup.from),
      to: mapPoint(withGroup.to),
      fromId: mapBinding(withGroup.fromId),
      toId: mapBinding(withGroup.toId),
    }
  })
}
