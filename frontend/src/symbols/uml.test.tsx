import { describe, expect, it } from 'vitest'
import { findSymbol } from './catalog'
import { expectSetInSidebar, expectWellFormedSet } from './setChecks'
import { uml } from './uml'

const REQUIRED = [
  'Class',
  'Object',
  'Interface',
  'Package',
  'Component',
  'Node',
  'Actor',
  'Use Case',
  'Note',
  'Activation',
]

describe('UML set', () => {
  it('provides the standard class-diagram symbols', () => {
    expect(uml.symbols.map((symbol) => symbol.name).sort()).toEqual([...REQUIRED].sort())
  })

  it('is well formed', () => {
    expectWellFormedSet(uml, 'uml/')
    expect(findSymbol('uml/class')?.name).toBe('Class')
  })

  it('appears in the sidebar as its own section', () => {
    expectSetInSidebar(uml)
  })
})
