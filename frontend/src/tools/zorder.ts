import type { Element } from '../engine/types'

/**
 * Z-order operations (Phase 2.6). Arrays are bottom-to-top: the last
 * element draws on top. All operations keep the relative order of the
 * elements they do not move, and return the input array unchanged when
 * the order would not change.
 */

function reorder(elements: Element[], next: Element[]): Element[] {
  if (next.length !== elements.length) return elements
  for (let i = 0; i < elements.length; i++) {
    if (next[i] !== elements[i]) return next
  }
  return elements
}

function partition(elements: Element[], ids: string[]): [Element[], Element[]] {
  const selected = new Set(ids)
  const kept: Element[] = []
  const picked: Element[] = []
  for (const element of elements) {
    ;(selected.has(element.id) ? picked : kept).push(element)
  }
  return [kept, picked]
}

/** Move the selection to the top of the stack. */
export function bringToFront(elements: Element[], ids: string[]): Element[] {
  if (ids.length === 0 || ids.length === elements.length) return elements
  const [kept, picked] = partition(elements, ids)
  return reorder(elements, [...kept, ...picked])
}

/** Move the selection to the bottom of the stack. */
export function sendToBack(elements: Element[], ids: string[]): Element[] {
  if (ids.length === 0 || ids.length === elements.length) return elements
  const [kept, picked] = partition(elements, ids)
  return reorder(elements, [...picked, ...kept])
}

/** Move each selected element one layer up (past unselected neighbours). */
export function moveForward(elements: Element[], ids: string[]): Element[] {
  if (ids.length === 0) return elements
  const selected = new Set(ids)
  const next = [...elements]
  for (let i = next.length - 2; i >= 0; i--) {
    if (selected.has(next[i].id) && !selected.has(next[i + 1].id)) {
      ;[next[i], next[i + 1]] = [next[i + 1], next[i]]
    }
  }
  return reorder(elements, next)
}

/** Move each selected element one layer down (past unselected neighbours). */
export function moveBackward(elements: Element[], ids: string[]): Element[] {
  if (ids.length === 0) return elements
  const selected = new Set(ids)
  const next = [...elements]
  for (let i = 1; i < next.length; i++) {
    if (selected.has(next[i].id) && !selected.has(next[i - 1].id)) {
      ;[next[i], next[i - 1]] = [next[i - 1], next[i]]
    }
  }
  return reorder(elements, next)
}
