import type { IconNode } from 'lucide'
import type { SymbolDefinition } from '../engine/types'
import type { SymbolSet } from './catalog'

/**
 * General icons from Lucide (ISC license, see docs/ICON_LICENSES.md).
 *
 * The icon data (~2000 glyphs) is only fetched with a dynamic import the
 * first time the user searches, so it ships as a separate lazy chunk and
 * never weighs down the initial bundle. Once loaded it becomes an
 * "Icons" sidebar section and every icon is a normal catalog symbol
 * (dragged to the canvas exactly like the hand-drawn sets).
 */

/** Sidebar section heading for Lucide icons. */
export const LUCIDE_CATEGORY = 'Icons'

/** Cap on how many icon hits are listed, so a broad query stays snappy. */
export const LUCIDE_LIMIT = 48

const STROKE = '#334155'

const SVG_OPEN =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none"` +
  ` stroke="${STROKE}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">`

let cache: SymbolSet | null = null
let pending: Promise<SymbolSet> | null = null

/** `ArrowRight` -> `arrow-right`, `AArrowDown` -> `a-arrow-down`. */
function kebab(name: string): string {
  return name
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
}

/** `ArrowRight` -> `Arrow Right`. */
function humanize(name: string): string {
  return kebab(name)
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function escapeAttr(value: string): string {
  // Built from escapes so no literal entity text appears in this source.
  const amp = '&'
  return value
    .replace(/&/g, `${amp}amp;`)
    .replace(/</g, `${amp}lt;`)
    .replace(/>/g, `${amp}gt;`)
    .replace(/"/g, `${amp}quot;`)
}

/** Serialize one Lucide icon node into standalone 24x24 SVG markup. */
function iconSvg(node: IconNode): string {
  const body = node
    .map(([tag, attrs]) => {
      const pairs = Object.entries(attrs)
        .filter(([key]) => key !== 'key')
        // `fillRule` -> `fill-rule`; already-kebab keys pass through.
        .map(
          ([key, value]) =>
            `${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}="${escapeAttr(String(value))}"`,
        )
        .join(' ')
      return `<${tag} ${pairs}/>`
    })
    .join('')
  return `${SVG_OPEN}${body}</svg>`
}

function definition(name: string, node: IconNode): SymbolDefinition {
  const slug = kebab(name)
  return {
    id: `lucide/${slug}`,
    name: humanize(name),
    category: LUCIDE_CATEGORY,
    // The kebab id plus the raw name make both `git branch` and `gitbranch` hit.
    tags: [slug, name.toLowerCase()],
    svg: iconSvg(node),
  }
}

function buildSet(module: { icons: Record<string, unknown> }): SymbolSet {
  const byId = new Map<string, SymbolDefinition>()
  for (const [name, node] of Object.entries(module.icons)) {
    if (!Array.isArray(node)) continue // non-icon exports (e.g. helpers)
    const symbol = definition(name, node as IconNode)
    if (!byId.has(symbol.id)) byId.set(symbol.id, symbol) // aliases may collide
  }
  return { category: LUCIDE_CATEGORY, symbols: [...byId.values()] }
}

/** The loaded icon set, or null while the lazy chunk is still cold. */
export function loadedLucideIcons(): SymbolSet | null {
  return cache
}

/** Load the Lucide chunk once; later calls resolve the cached set. */
export function loadLucideIcons(): Promise<SymbolSet> {
  if (cache) return Promise.resolve(cache)
  pending ??= import('lucide').then((module) => {
    cache = buildSet(module)
    return cache
  })
  return pending
}

/** Drop the cached set (tests that need a cold start). */
export function resetLucideIcons(): void {
  cache = null
  pending = null
}
