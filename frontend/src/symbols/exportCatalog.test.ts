/**
 * Regenerates `backend/app/libraries/symbols.json` from the catalog this
 * app authors, so the API and the editor can never drift apart. The test
 * is skipped unless you ask for the export:
 *
 *   $env:EXPORT_SYMBOLS = '1'; npx vitest run src/symbols/exportCatalog.test.ts
 *
 * (PowerShell; on other shells `EXPORT_SYMBOLS=1 npm test`.)
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { expect, it } from 'vitest'
import { symbolSets } from './catalog'

it.skipIf(process.env.EXPORT_SYMBOLS !== '1')(
  'writes the backend catalog',
  () => {
    const dir = path.resolve(process.cwd(), '../backend/app/libraries')
    mkdirSync(dir, { recursive: true })

    const sets = symbolSets().map((set) => ({
      category: set.category,
      symbols: set.symbols.map(({ id, name, category, tags, svg }) => ({
        id,
        name,
        category,
        tags,
        svg,
      })),
    }))
    writeFileSync(path.join(dir, 'symbols.json'), `${JSON.stringify({ sets }, null, 2)}\n`, 'utf8')

    expect(sets.length).toBeGreaterThan(0)
  },
  10_000,
)
