import { describe, expect, it } from 'vitest'
import type { SymbolSet } from './catalog'
import { findSymbol, searchSymbols } from './catalog'
import { LUCIDE_CATEGORY, loadedLucideIcons, loadLucideIcons, resetLucideIcons } from './lucideIcons'

describe('lucide general icons', () => {
  it('lazy-loads the icon chunk on first use and caches it', async () => {
    resetLucideIcons()
    expect(loadedLucideIcons()).toBeNull() // cold: nothing fetched yet

    const set = await loadLucideIcons()
    expect(set.category).toBe(LUCIDE_CATEGORY)
    expect(set.symbols.length).toBeGreaterThan(1000)
    expect(loadedLucideIcons()).toBe(set)

    // Second call resolves the same cached set (no re-import).
    expect(await loadLucideIcons()).toBe(set)
  })

  it('turns every icon into a well-formed catalog symbol', async () => {
    const set = await loadLucideIcons()

    const ids = set.symbols.map((symbol) => symbol.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const symbol of set.symbols) {
      expect(symbol.id.startsWith('lucide/')).toBe(true)
      expect(symbol.category).toBe(LUCIDE_CATEGORY)
      expect(symbol.name.length).toBeGreaterThan(0)
    }

    // Parse a sample (DOMParser over ~2000 icons is slow in jsdom): every
    // icon shares the same builder, so a spread sample covers the paths
    // that vary (tags, attribute conversion, escaping).
    const sample = [...set.symbols.slice(0, 60), ...set.symbols.filter((s) => s.id === 'lucide/arrow-right')]
    const parser = new DOMParser()
    for (const symbol of sample) {
      const document = parser.parseFromString(symbol.svg, 'image/svg+xml')
      expect(document.querySelector('parsererror')).toBeNull()
      expect(document.documentElement.getAttribute('viewBox')).toBe('0 0 24 24')
      expect(document.documentElement.getAttribute('stroke-linecap')).toBe('round')
      expect(document.querySelector('path, circle, line, rect, polygon, ellipse')).toBeTruthy()
    }
  }, 20000)

  it('kebab-cases names into ids', async () => {
    await loadLucideIcons()

    expect(findSymbol('lucide/arrow-right')?.name).toBe('Arrow Right')
    expect(findSymbol('lucide/git-branch')?.name).toBe('Git Branch')
    expect(findSymbol('lucide/search')?.name).toBe('Search')
    expect(findSymbol('lucide/not-a-real-icon')).toBeNull()
  })

  it('is searchable alongside catalog symbols', async () => {
    const set = await loadLucideIcons()

    const hit = searchSymbols('git branch', [set]).flatMap((group: SymbolSet) => group.symbols)
    expect(hit.map((symbol) => symbol.id)).toContain('lucide/git-branch')

    const none = searchSymbols('definitely-not-an-icon', [set])
    expect(none.flatMap((group: SymbolSet) => group.symbols)).toHaveLength(0)
  })
})
