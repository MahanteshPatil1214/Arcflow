/**
 * The shared scene document (Phase 7.2): the canvas's element list mapped
 * onto a Yjs document so every browser on a project converges on it.
 *
 * Layout: element values live in a map keyed by id, render order in a
 * separate array of ids. Keeping order out of the values means edits to
 * different elements — or adds from two browsers at once — never fight.
 * `writeScene` only touches what actually changed, so a stale local copy
 * can never clobber a newer remote edit, and `readScene` de-duplicates
 * ids because concurrent rebuilds of the order array can briefly produce
 * the same id twice.
 *
 * Values are cloned in both directions: the document must never alias a
 * canvas object (an in-place mutation would otherwise go unnoticed by the
 * sync), and the canvas must never alias a document object.
 */

import * as Y from 'yjs'
import type { Element } from '../engine/types'

const ELEMENTS = 'elements'
const ORDER = 'order'

/** Deep JSON clone — elements are plain JSON by contract (see Scene). */
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function elementsEqual(a: Element, b: Element): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** True when two scenes hold the same elements in the same order. */
export function sameScene(a: Element[], b: Element[]): boolean {
  return a.length === b.length && a.every((element, index) => elementsEqual(element, b[index]))
}

/**
 * Write the canvas scene into the document, touching only changed, added
 * or removed elements so concurrent edits elsewhere survive.
 */
export function writeScene(doc: Y.Doc, elements: Element[]): void {
  const map = doc.getMap<Element>(ELEMENTS)
  const order = doc.getArray<string>(ORDER)
  doc.transact(() => {
    const present = new Set<string>()
    for (const element of elements) {
      present.add(element.id)
      const current = map.get(element.id)
      if (current === undefined || !elementsEqual(current, element)) {
        map.set(element.id, clone(element))
      }
    }
    for (const key of [...map.keys()]) {
      if (!present.has(key)) map.delete(key)
    }
    syncOrder(
      order,
      elements.map((element) => element.id),
    )
  })
}

/** The document's scene in render order; ids without a value are skipped. */
export function readScene(doc: Y.Doc): Element[] {
  const map = doc.getMap<Element>(ELEMENTS)
  const order = doc.getArray<string>(ORDER)
  const seen = new Set<string>()
  const elements: Element[] = []
  for (const id of order.toArray()) {
    if (seen.has(id)) continue // concurrent rebuilds can duplicate an id
    seen.add(id)
    const element = map.get(id)
    if (element !== undefined) elements.push(clone(element))
  }
  return elements
}

/** Reconcile the id array with `want` using the least invasive edits. */
function syncOrder(order: Y.Array<string>, want: string[]): void {
  const current = order.toArray()
  const wanted = new Set(want)
  const removed = current.filter((id) => !wanted.has(id))
  const missing = want.filter((id) => !current.includes(id))
  // The ids shared by both sides, in either sequence: a mismatch means a
  // z-order change (or a race), which only a rebuild can express.
  const orderChanged =
    current.filter((id) => wanted.has(id)).join(' ') !==
    want.filter((id) => current.includes(id)).join(' ')

  if (removed.length === 0 && missing.length === 0 && !orderChanged) return

  if (orderChanged) {
    // Rebuild: concurrent inserts from other browsers anchor to untouched
    // positions and survive; readScene de-duplicates any repeats.
    order.delete(0, order.length)
    order.insert(0, want)
    return
  }

  // Membership-only change: minimal, concurrency-friendly edits.
  for (const id of removed) {
    order.delete(order.toArray().indexOf(id), 1)
  }
  for (const id of missing) {
    let insertAt = 0
    for (let back = want.indexOf(id) - 1; back >= 0; back--) {
      const previous = order.toArray().indexOf(want[back])
      if (previous !== -1) {
        insertAt = previous + 1
        break
      }
    }
    order.insert(insertAt, [id])
  }
}
