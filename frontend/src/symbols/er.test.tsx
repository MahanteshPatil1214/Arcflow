import { describe, expect, it } from 'vitest'
import { findSymbol } from './catalog'
import { er } from './er'
import { expectSetInSidebar, expectWellFormedSet } from './setChecks'

const REQUIRED = [
  'Entity',
  'Weak Entity',
  'Relationship',
  'Identifying Relationship',
  'Attribute',
  'Multivalued Attribute',
  'Key Attribute',
  'Derived Attribute',
]

describe('ER set', () => {
  it('provides the Chen-notation entity-relationship symbols', () => {
    expect(er.symbols.map((symbol) => symbol.name).sort()).toEqual([...REQUIRED].sort())
  })

  it('is well formed', () => {
    expectWellFormedSet(er, 'er/')
    expect(findSymbol('er/relationship')?.name).toBe('Relationship')
  })

  it('appears in the sidebar as its own section', () => {
    expectSetInSidebar(er)
  })
})
