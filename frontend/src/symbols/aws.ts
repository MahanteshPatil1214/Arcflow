import type { SymbolSet } from './catalog'
import { define, palette } from './svg'

/**
 * AWS architecture glyphs: original artwork drawn for Arcflow (see
 * docs/ICON_LICENSES.md) on the shared grid, in an amber palette.
 */

const p = palette('#fffbeb', '#b45309')

const cylinder =
  p.solid('M4 7v9.5a8 2.6 0 0 0 16 0V7') + p.ellipse(12, 7, 8, 2.6)

export const aws: SymbolSet = {
  category: 'AWS',
  symbols: [
    define(
      'AWS',
      'aws',
      'Compute',
      'compute',
      ['ec2', 'instance', 'virtual machine', 'server', 'cpu'],
      p.rect(8, 8, 8, 8, 1) +
        p.path('M10 8V5M14 8V5M10 16v3M14 16v3M8 10H5M8 14H5M16 10h3M16 14h3'),
    ),

    define(
      'AWS',
      'aws',
      'Storage',
      'storage',
      ['s3', 'bucket', 'object', 'files'],
      p.solid('M4 7h16l-1.6 11.5H5.6z') + p.ellipse(12, 7, 8, 2.5),
    ),

    define(
      'AWS',
      'aws',
      'Database',
      'database',
      ['rds', 'aurora', 'dynamodb', 'table'],
      cylinder,
    ),

    define(
      'AWS',
      'aws',
      'Cloud Network',
      'network',
      ['vpc', 'cloud', 'internet', 'edge'],
      p.solid('M7 17h10a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 6.2 9.4a3.9 3.9 0 0 0 .8 7.56z'),
    ),
  ],
}
