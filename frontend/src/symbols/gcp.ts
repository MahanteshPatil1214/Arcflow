import type { SymbolSet } from './catalog'
import { define, palette } from './svg'

/**
 * Google Cloud architecture glyphs: original artwork drawn for Arcflow
 * (see docs/ICON_LICENSES.md) on the shared grid, in Google blue.
 */

const p = palette('#eff6ff', '#1a73e8')

export const gcp: SymbolSet = {
  category: 'Google Cloud',
  symbols: [
    define(
      'Google Cloud',
      'gcp',
      'Compute',
      'compute',
      ['gce', 'instance', 'vm', 'machine'],
      p.circle(12, 12, 8) + p.rect(9, 9, 6, 6, 0.5),
    ),

    define(
      'Google Cloud',
      'gcp',
      'Storage',
      'storage',
      ['bucket', 'gcs', 'object', 'files'],
      p.rect(4, 8, 16, 11, 1) + p.solid('M6 4h12l2 4H4z'),
    ),

    define(
      'Google Cloud',
      'gcp',
      'Database',
      'database',
      ['spanner', 'bigtable', 'sql', 'firestore'],
      p.solid('M4 7v9.5a8 2.6 0 0 0 16 0V7') + p.ellipse(12, 7, 8, 2.6),
    ),

    define(
      'Google Cloud',
      'gcp',
      'Network',
      'network',
      ['vpc', 'globe', 'internet', 'edge', 'cdn'],
      p.circle(12, 12, 8) +
        p.path('M4 12h16') +
        p.path('M12 4c3.2 3.4 3.2 12.6 0 16M12 4c-3.2 3.4-3.2 12.6 0 16'),
    ),
  ],
}
