import { expect } from 'vitest'
import { render, within } from '@testing-library/react'
import type { SymbolSet } from './catalog'
import SymbolSidebar from './SymbolSidebar'

/**
 * Structural checks shared by the symbol-set tests: ids are unique and
 * prefixed, metadata is complete, and the SVG parses with the standard
 * 24x24 viewBox plus at least one drawable shape.
 */
export function expectWellFormedSet(set: SymbolSet, idPrefix: string): void {
  expect(set.symbols.length).toBeGreaterThan(0)

  const ids = set.symbols.map((symbol) => symbol.id)
  expect(new Set(ids).size).toBe(ids.length)

  const parser = new DOMParser()
  for (const symbol of set.symbols) {
    expect(symbol.id.startsWith(idPrefix)).toBe(true)
    expect(symbol.category).toBe(set.category)
    expect(symbol.name.length).toBeGreaterThan(0)
    expect(symbol.tags.length).toBeGreaterThan(0)

    const document = parser.parseFromString(symbol.svg, 'image/svg+xml')
    expect(document.querySelector('parsererror')).toBeNull()
    expect(document.documentElement.tagName).toBe('svg')
    expect(document.documentElement.getAttribute('viewBox')).toBe('0 0 24 24')
    expect(document.querySelector('rect, polygon, path, circle, ellipse')).toBeTruthy()
  }
}

/** The set is rendered in the sidebar with one item per symbol. */
export function expectSetInSidebar(set: SymbolSet): void {
  // Query within this render only: several sets may be checked in one test.
  const { container } = render(<SymbolSidebar />)
  const scope = within(container)

  const heading = scope.getByRole('heading', { name: set.category })
  const section = heading.closest('section')
  expect(section).toBeTruthy()
  expect(section?.querySelectorAll('li').length).toBe(set.symbols.length)
  for (const symbol of set.symbols) {
    expect(section?.textContent).toContain(symbol.name)
  }
}
