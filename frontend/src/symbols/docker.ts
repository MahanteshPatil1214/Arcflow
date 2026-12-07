import type { SymbolSet } from './catalog'
import { define, palette } from './svg'

/**
 * Container/runtime glyphs for the Docker section: original artwork drawn
 * for Arcflow (see docs/ICON_LICENSES.md) — not the Docker whale — in
 * Docker blue.
 */

const p = palette('#eff6ff', '#2496ed')

export const docker: SymbolSet = {
  category: 'Docker',
  symbols: [
    define(
      'Docker',
      'docker',
      'Container',
      'container',
      ['runtime', 'isolated', 'instance', 'sandbox'],
      p.rect(3, 8, 18, 9, 1) + p.path('M8 8v9M12 8v9M16 8v9'),
    ),

    define(
      'Docker',
      'docker',
      'Image',
      'image',
      ['layer', 'artifact', 'snapshot', 'template'],
      p.rect(5, 4, 14, 16, 1.5) + p.path('M5 9.3h14M5 14.6h14'),
    ),

    define(
      'Docker',
      'docker',
      'Volume',
      'volume',
      ['disk', 'persist', 'storage', 'mount'],
      p.ellipse(12, 9, 8, 3) + p.ellipse(12, 15, 8, 3) + p.path('M4 9v6M20 9v6'),
    ),

    define(
      'Docker',
      'docker',
      'Network',
      'network',
      ['bridge', 'link', 'mesh', 'overlay'],
      p.circle(6, 6.5, 3) +
        p.circle(18, 6.5, 3) +
        p.circle(12, 17.5, 3) +
        p.path('M8.6 7.4l2.2 7M15.4 7.4l-2.2 7M9 6.5h6'),
    ),
  ],
}
