import type { Element, Style } from '../engine/types'

/**
 * Apply a style patch to the selected elements (Phase 2.3).
 * Elements keep their identity when not selected, and style objects are
 * always replaced (never mutated) so React sees the change.
 */
export function applyStylePatch(
  elements: Element[],
  ids: string[],
  patch: Partial<Style>,
): Element[] {
  if (ids.length === 0 || Object.keys(patch).length === 0) return elements
  const selected = new Set(ids)

  let changed = false
  const next = elements.map((element) => {
    if (!selected.has(element.id)) return element
    changed = true
    return { ...element, style: { ...element.style, ...patch } }
  })
  return changed ? next : elements
}

/** True for `#rgb`/`#rrggbb` colours (what `<input type="color">` accepts). */
export function isHexColor(value: string): boolean {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value)
}

/** Whether a fill value paints something visible. */
export function hasVisibleFill(fill: string): boolean {
  return fill !== '' && fill !== 'none'
}
