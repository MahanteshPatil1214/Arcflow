/**
 * The backend serves `backend/app/libraries/symbols.json`; the symbol sets
 * are authored in this app. This test keeps the two in step — when it
 * fails, re-export the catalog (see `exportCatalog.test.ts`):
 *
 *   $env:EXPORT_SYMBOLS = '1'; npx vitest run src/symbols/exportCatalog.test.ts
 */

import { describe, expect, it } from 'vitest'
import catalog from '../../../backend/app/libraries/symbols.json'
import { symbolSets } from './catalog'

interface ExportedSymbol {
  id: string
  name: string
  category: string
  tags: string[]
  svg: string
}

interface ExportedCatalog {
  sets: { category: string; symbols: ExportedSymbol[] }[]
}

function bundled(): ExportedCatalog {
  return {
    sets: symbolSets().map((set) => ({
      category: set.category,
      symbols: set.symbols.map(({ id, name, category, tags, svg }) => ({
        id,
        name,
        category,
        tags,
        svg,
      })),
    })),
  }
}

describe('backend symbol catalog', () => {
  it('is identical to the catalog bundled with the editor', () => {
    expect(catalog as unknown as ExportedCatalog).toEqual(bundled())
  })

  it('serves every id exactly once (drag/drop resolves by id)', () => {
    const ids = (catalog as unknown as ExportedCatalog).sets.flatMap((set) =>
      set.symbols.map((symbol) => symbol.id),
    )
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBeGreaterThan(20)
  })
})
