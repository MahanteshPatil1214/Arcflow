import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { findSymbol } from './catalog'
import { flowchart } from './flowchart'
import { expectSetInSidebar, expectWellFormedSet } from './setChecks'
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

  it('is well formed', () => {
    expectWellFormedSet(flowchart, 'flowchart/')
    expect(findSymbol('flowchart/decision')?.name).toBe('Decision')
  })

  it('appears in the sidebar as its own section', () => {
    expectSetInSidebar(flowchart)
  })

  it('is reachable through search', () => {
    render(<SymbolSidebar />)

    fireEvent.change(screen.getByLabelText('Search symbols'), { target: { value: 'hexagon' } })

    expect(screen.getByText('Preparation')).toBeTruthy()
    expect(screen.queryByText('Database')).toBeNull()
  })
})
