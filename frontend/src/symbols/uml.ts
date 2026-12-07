import type { SymbolSet } from './catalog'
import { circle, define, ellipse, filled, path, polygon, rect } from './svg'

/**
 * UML class-diagram symbols: class, object, interface, package,
 * component, node, actor, use case, note and activation.
 */

/** Line style for the stick-figure actor limbs. */
const stick = `fill="none" stroke="#475569" stroke-width="1.5" stroke-linecap="round"`

export const uml: SymbolSet = {
  category: 'UML',
  symbols: [
    define('UML', 'uml', 'Class', 'class', ['object', 'type', 'classifier', 'static'],
      rect(2, 4, 20, 16) + path('M2 9h20M2 14h20')),

    define('UML', 'uml', 'Object', 'object', ['instance', 'runtime', 'object'],
      rect(2, 5, 20, 14) + path('M4 9h16')),

    define('UML', 'uml', 'Interface', 'interface', ['lollipop', 'contract', 'port', 'api'],
      path('M3 12h10') + circle(17, 12, 4)),

    define('UML', 'uml', 'Package', 'package', ['namespace', 'folder', 'module'],
      path('M3 7h6l2 2h10v11H3z', filled)),

    define('UML', 'uml', 'Component', 'component', ['part', 'library', 'plugin'],
      rect(4, 8, 5, 3) + rect(4, 14, 5, 3) + rect(7, 5, 15, 14)),

    define('UML', 'uml', 'Node', 'node', ['3d', 'deployment', 'server', 'device'],
      polygon('4,9 8,5 21,5 17,9') + polygon('17,9 21,5 21,16 17,19') + rect(4, 9, 13, 10)),

    define('UML', 'uml', 'Actor', 'actor', ['user', 'person', 'role', 'agent'],
      circle(12, 5, 3) + path('M12 8v6M7 11h10M12 14l-3.5 5M12 14l3.5 5', stick)),

    define('UML', 'uml', 'Use Case', 'use-case', ['usecase', 'scenario', 'requirement'],
      ellipse(12, 12, 10, 6)),

    define('UML', 'uml', 'Note', 'note', ['annotation', 'comment', 'remark'],
      path('M4 4h12l4 4v12H4z', filled) + path('M16 4v4h4')),

    define('UML', 'uml', 'Activation', 'activation', ['execution', 'lifeline', 'bar'],
      rect(10, 3, 4, 18)),
  ],
}
