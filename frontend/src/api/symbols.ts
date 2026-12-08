/** The symbol library served by `GET /libraries/symbols`. */

import type { SymbolSet } from '../symbols/catalog'
import { apiRequest } from './client'

export interface SymbolLibrary {
  /** All symbol sets, in display order. */
  sets: SymbolSet[]
}

/**
 * Load the catalog from the backend. The caller falls back to its bundled
 * copy when this rejects (offline, dev backend not running).
 */
export function fetchSymbols(): Promise<SymbolSet[]> {
  return apiRequest<SymbolLibrary>('/libraries/symbols').then((library) => library.sets)
}
