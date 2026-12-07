import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { findSymbol } from './catalog'
import { flowchart } from './flowchart'
import SymbolSidebar from './SymbolSidebar'

const REQUIRED = [
  'Process',
  'Decision',
  'Terminator',
  'Database',
  'Document',
  'Input/Output',
  'Preparation',
  'Manual Input',
  'Manual Operation',
  'Connector',
  'Off-page Connector',
  'Loop Limit',
]

describe('flowchart set', () => {
  it('provides every classic flowchart symbol', () => {
    expect(flowchart.symbols.map((symbol) => symbol.name).sort()).toEqual([...REQUIRED].sort())
  })

  it('names each symbol with a flowchart/ id and usable tags', () => {
    const ids = flowchart.symbols.map((symbol) => symbol.id)
    expect(new Set(ids).size).toBe(flowchart.symbols.length)
    for (const symbol of flowchart.symbols) {
      expect(symbol.id.startsWith('flowchart/')).toBe(true)
      expect(symbol.category).toBe('Flowchart')
      expect(symbol.tags.length).toBeGreaterThan(0)
      expect(symbol.name.length).toBeGreaterThan(0)
    }
    expect(findSymbol('flowchart/decision')?.name).toBe('Decision')
  })

  it('emits valid SVG markup with a square viewBox', () => {
    const parser = new DOMParser()
    for (const symbol of flowchart.symbols) {
      const document = parser.parseFromString(symbol.svg, 'image/svg+xml')
      expect(document.querySelector('parsererror')).toBeNull()
      expect(document.documentElement.tagName).toBe('svg')
      expect(document.documentElement.getAttribute('viewBox')).toBe('0 0 24 24')
      // Each symbol draws at least one visible shape.
      expect(document.querySelector('rect, polygon, path, circle, ellipse')).toBeTruthy()
    }
  })

  it('appears in the sidebar as its own section', () => {
    render(<SymbolSidebar />)

    const section = screen.getByRole('heading', { name: 'Flowchart' }).closest('section')
    expect(section).toBeTruthy()
    for (const name of REQUIRED) {
      expect(section?.textContent).toContain(name)
    }
    // Two items per row on the grid.
    expect(section?.querySelectorAll('li').length).toBe(REQUIRED.length)
  })

  it('is reachable through search', () => {
    render(<SymbolSidebar />)

    fireEvent.change(screen.getByLabelText('Search symbols'), { target: { value: 'db' } })

    expect(screen.getByText('Database')).toBeTruthy()
    expect(screen.queryByText('Preparation')).toBeNull()
  })
})
