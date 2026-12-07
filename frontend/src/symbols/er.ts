import type { SymbolSet } from './catalog'
import { dashed, define, ellipse, path, polygon, rect } from './svg'

/**
 * Entity-relationship symbols in Chen notation: entities, relationships
 * and the attribute variants (plain, multivalued, keyed, derived).
 */

export const er: SymbolSet = {
  category: 'ER',
  symbols: [
    define('ER', 'er', 'Entity', 'entity', ['strong', 'table', 'box'],
      rect(3, 7, 18, 10)),

    define('ER', 'er', 'Weak Entity', 'weak-entity', ['weak', 'dependent', 'nested'],
      rect(3, 7, 18, 10) + rect(5, 9, 14, 6)),

    define('ER', 'er', 'Relationship', 'relationship', ['association', 'link', 'diamond'],
      polygon('12,4 21,12 12,20 3,12')),

    define(
      'ER',
      'er',
      'Identifying Relationship',
      'identifying-relationship',
      ['identifying', 'weak', 'total', 'diamond'],
      polygon('12,4 21,12 12,20 3,12') + polygon('12,7 17.5,12 12,17 6.5,12'),
    ),

    define('ER', 'er', 'Attribute', 'attribute', ['field', 'column', 'property', 'value'],
      ellipse(12, 12, 9, 5)),

    define(
      'ER',
      'er',
      'Multivalued Attribute',
      'multivalued-attribute',
      ['multi', 'list', 'set', 'array'],
      ellipse(12, 12, 9, 5) + ellipse(12, 12, 7, 3),
    ),

    define(
      'ER',
      'er',
      'Key Attribute',
      'key-attribute',
      ['key', 'primary', 'id', 'unique'],
      ellipse(12, 12, 9, 5) + path('M8 14.5h8'),
    ),

    define(
      'ER',
      'er',
      'Derived Attribute',
      'derived-attribute',
      ['derived', 'computed', 'calculated'],
      ellipse(12, 12, 9, 5, dashed),
    ),
  ],
}
