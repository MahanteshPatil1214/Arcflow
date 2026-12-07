import type { DragEvent } from 'react'
import type { SymbolDefinition } from '../engine/types'
import { aws } from './aws'
import { azure } from './azure'
import { docker } from './docker'
import { er } from './er'
import { flowchart } from './flowchart'
import { gcp } from './gcp'
import { kubernetes } from './kubernetes'
import { loadedLucideIcons } from './lucideIcons'
import { uml } from './uml'

/**
 * Symbol library catalog.
 *
 * A `SymbolSet` is one sidebar section. Sets live in their own modules
 * (`basics`, and from Phase 3.3 on: flowchart, UML/ER, cloud, ...) and are
 * registered in `sets` below, so adding a library is a one-line change.
 */

/** A group of symbols shown as one sidebar section. */
export interface SymbolSet {
  /** Section heading; also matched by search queries. */
  category: string
  symbols: SymbolDefinition[]
}

/** dataTransfer payload type used while dragging a symbol to the canvas. */
export const SYMBOL_MIME = 'application/x-arcflow-symbol'

/**
 * Attach the symbol id to a drag: a custom MIME for the canvas, plus
 * `text/plain` as the cross-browser fallback (only ids that resolve
 * against the catalog are ever placed).
 */
export function startSymbolDrag(event: DragEvent, definition: SymbolDefinition): void {
  const transfer = event.dataTransfer
  if (!transfer) return
  transfer.setData(SYMBOL_MIME, definition.id)
  transfer.setData('text/plain', definition.id)
  transfer.effectAllowed = 'copy'
}

/** Starter set: generic primitives, available from the first sidebar build. */
const basics: SymbolSet = {
  category: 'Basics',
  symbols: [
    {
      id: 'basics/card',
      name: 'Card',
      category: 'Basics',
      tags: ['box', 'rectangle', 'panel'],
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' +
        '<rect x="3" y="5" width="18" height="14" rx="2" fill="#f8fafc" stroke="#475569" stroke-width="1.5"/>' +
        '</svg>',
    },
    {
      id: 'basics/note',
      name: 'Note',
      category: 'Basics',
      tags: ['memo', 'text', 'comment'],
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' +
        '<rect x="4" y="3" width="16" height="18" rx="1.5" fill="#fffbeb" stroke="#b45309" stroke-width="1.5"/>' +
        '<path d="M7 8h10M7 12h10M7 16h6" fill="none" stroke="#b45309" stroke-width="1.5"/>' +
        '</svg>',
    },
  ],
}

/** Every registered set, in display order. */
const sets: SymbolSet[] = [flowchart, uml, er, aws, azure, gcp, kubernetes, docker, basics]

/** All registered sets. */
export function symbolSets(): SymbolSet[] {
  return sets
}

/** Every symbol across all sets. */
export function allSymbols(): SymbolDefinition[] {
  return sets.flatMap((set) => set.symbols)
}

/**
 * Look a symbol up by its catalog id, or null when it is unknown.
 * The lazily-loaded Lucide icons are consulted once their chunk has
 * arrived, so drops of general icons resolve too.
 */
export function findSymbol(id: string): SymbolDefinition | null {
  const hit = allSymbols().find((definition) => definition.id === id)
  if (hit) return hit
  return loadedLucideIcons()?.symbols.find((definition) => definition.id === id) ?? null
}

function matches(definition: SymbolDefinition, category: string, query: string): boolean {
  return [definition.id, definition.name, category, ...definition.tags]
    .join(' ')
    .toLowerCase()
    .includes(query)
}

/**
 * The sets to display for a search query: matching symbols grouped by
 * their original section, empty sections dropped. An empty query returns
 * the catalog unchanged.
 */
export function searchSymbols(
  query: string,
  source: readonly SymbolSet[] = sets,
): SymbolSet[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return source.map((set) => ({ ...set, symbols: [...set.symbols] }))

  return source
    .map((set) => ({
      ...set,
      symbols: set.symbols.filter((definition) => matches(definition, set.category, normalized)),
    }))
    .filter((set) => set.symbols.length > 0)
}
