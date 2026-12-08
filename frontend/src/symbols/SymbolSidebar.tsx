import { useEffect, useRef, useState } from 'react'
import type { SymbolDefinition } from '../engine/types'
import { fetchSymbols } from '../api/symbols'
import type { SymbolSet } from './catalog'
import { searchSymbols, startSymbolDrag, symbolSets } from './catalog'
import { LUCIDE_CATEGORY, LUCIDE_LIMIT, loadLucideIcons, loadedLucideIcons } from './lucideIcons'

interface SymbolSidebarProps {
  /** Sets to display; when omitted they are loaded from the API. */
  sets?: SymbolSet[]
}

/**
 * Left-hand symbol library: symbols grouped by category with a search
 * box; items are dragged from here onto the canvas to place them.
 *
 * The catalog comes from `GET /libraries/symbols`; the bundled copy is
 * shown immediately and kept whenever the API cannot be reached, so the
 * editor still works offline.
 *
 * A non-empty query also searches the general Lucide icon library,
 * which is lazy-loaded on first use (a separate chunk) and appended as
 * an "Icons" section.
 */
export default function SymbolSidebar({ sets: provided }: SymbolSidebarProps) {
  const [query, setQuery] = useState('')
  // Bundled catalog first (instant paint), replaced by the API's copy.
  const [sets, setSets] = useState<SymbolSet[]>(() => provided ?? symbolSets())
  // The Lucide chunk, resolved lazily on the first search (null = cold).
  const [icons, setIcons] = useState<SymbolSet | null>(() => loadedLucideIcons())
  const alive = useRef(true)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  // An explicit `sets` prop (tools, tests) is authoritative — no fetch.
  useEffect(() => {
    if (provided) return
    fetchSymbols()
      .then((remote) => {
        if (alive.current && remote.length > 0) setSets(remote)
      })
      .catch(() => {
        // Offline or no backend: keep the bundled catalog.
      })
  }, [provided])

  const trimmed = query.trim()

  function handleQuery(value: string) {
    setQuery(value)
    // First search kicks off the lazy chunk; later searches reuse it.
    if (value.trim() && !icons) {
      void loadLucideIcons().then((set) => {
        if (alive.current) setIcons(set)
      })
    }
  }

  const sections = searchSymbols(query, sets)
  const iconHits: SymbolDefinition[] =
    trimmed && icons
      ? searchSymbols(trimmed, [icons])
          .flatMap((hit) => hit.symbols)
          .slice(0, LUCIDE_LIMIT)
      : []
  const allSections: SymbolSet[] = iconHits.length
    ? [...sections, { category: LUCIDE_CATEGORY, symbols: iconHits }]
    : sections
  const loadingIcons = Boolean(trimmed) && icons === null
  const nothingShown = sections.length === 0 && iconHits.length === 0

  return (
    <aside className="symbol-sidebar" aria-label="Symbol library">
      <input
        className="symbol-search"
        type="search"
        aria-label="Search symbols"
        placeholder="Search symbols"
        value={query}
        onChange={(event) => handleQuery(event.target.value)}
      />

      {nothingShown && loadingIcons && <p className="symbol-empty">Loading icons...</p>}
      {nothingShown && !loadingIcons && <p className="symbol-empty">No symbols match</p>}

      {allSections.map((set) => (
        <section key={set.category} className="symbol-section">
          <h3 className="symbol-section-title">{set.category}</h3>
          <ul className="symbol-list">
            {set.symbols.map((definition) => (
              <li
                key={definition.id}
                className="symbol-item"
                draggable
                onDragStart={(event) => startSymbolDrag(event, definition)}
              >
                <span
                  className="symbol-thumb"
                  aria-hidden="true"
                  dangerouslySetInnerHTML={{ __html: definition.svg }}
                />
                <span className="symbol-item-name">{definition.name}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </aside>
  )
}
