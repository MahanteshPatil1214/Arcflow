import type { SymbolSet } from './catalog'
import { define, palette } from './svg'

/**
 * Azure architecture glyphs: original artwork drawn for Arcflow (see
 * docs/ICON_LICENSES.md) on the shared grid, in Microsoft blue.
 */

const p = palette('#eff6ff', '#0078d4')

export const azure: SymbolSet = {
  category: 'Azure',
  symbols: [
    define(
      'Azure',
      'azure',
      'Compute',
      'compute',
      ['vm', 'virtual machine', 'scale set', 'server'],
      p.polygon('12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5') + p.rect(9, 9, 6, 6, 0.5),
    ),

    define(
      'Azure',
      'azure',
      'Storage',
      'storage',
      ['blob', 'files', 'account', 'tier'],
      p.rect(4, 5, 16, 4, 1) + p.rect(4, 10, 16, 4, 1) + p.rect(4, 15, 16, 4, 1),
    ),

    define(
      'Azure',
      'azure',
      'Database',
      'database',
      ['sql', 'cosmos', 'postgres', 'table'],
      p.solid('M4 7v9.5a8 2.6 0 0 0 16 0V7') + p.ellipse(12, 7, 8, 2.6),
    ),

    define(
      'Azure',
      'azure',
      'Web App',
      'web-app',
      ['app service', 'website', 'browser', 'frontend'],
      p.rect(3, 5, 18, 14, 2) +
        p.path('M3 9.5h18') +
        p.circle(6.5, 7.2, 0.9) +
        p.circle(9.5, 7.2, 0.9),
    ),
  ],
}
