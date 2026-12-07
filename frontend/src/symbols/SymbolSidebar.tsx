import { useState } from 'react'
import type { SymbolSet } from './catalog'
import { searchSymbols, startSymbolDrag, symbolSets } from './catalog'

interface SymbolSidebarProps {
  /** Sets to display; defaults to the registered catalog. */
  sets?: SymbolSet[]
}

/**
 * Left-hand symbol library: symbols grouped by category with a search
 * box; items are dragged from here onto the canvas to place them.
 */
export default function SymbolSidebar({ sets = symbolSets() }: SymbolSidebarProps) {
  const [query, setQuery] = useState('')
  const sections = searchSymbols(query, sets)

  return (
    <aside className="symbol-sidebar" aria-label="Symbol library">
      <input
        className="symbol-search"
        type="search"
        aria-label="Search symbols"
        placeholder="Search symbols"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />

      {sections.length === 0 && <p className="symbol-empty">No symbols match</p>}

      {sections.map((set) => (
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
