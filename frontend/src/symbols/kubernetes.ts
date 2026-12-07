import type { SymbolSet } from './catalog'
import { define, palette } from './svg'

/**
 * Kubernetes architecture glyphs: original artwork drawn for Arcflow (see
 * docs/ICON_LICENSES.md) — not the CNCF logo — in Kubernetes blue.
 */

const p = palette('#eff6ff', '#326ce5')

export const kubernetes: SymbolSet = {
  category: 'Kubernetes',
  symbols: [
    define(
      'Kubernetes',
      'k8s',
      'Pod',
      'pod',
      ['kubernetes', 'container', 'unit', 'application'],
      p.rect(4, 6, 16, 12, 2) +
        p.rect(7, 9, 4, 3.5, 0.5) +
        p.rect(13, 9, 4, 3.5, 0.5) +
        p.rect(7, 13.5, 10, 2.5, 0.5),
    ),

    define(
      'Kubernetes',
      'k8s',
      'Node',
      'node',
      ['worker', 'minion', 'machine', 'cluster member'],
      p.polygon('12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5') + p.circle(12, 12, 3.2),
    ),

    define(
      'Kubernetes',
      'k8s',
      'Deployment',
      'deployment',
      ['rollout', 'replica', 'workload', 'stateless'],
      p.rect(3, 9, 5.5, 6, 1) + p.rect(9.25, 9, 5.5, 6, 1) + p.rect(15.5, 9, 5.5, 6, 1),
    ),

    define(
      'Kubernetes',
      'k8s',
      'Service',
      'service',
      ['expose', 'load balance', 'proxy', 'port'],
      p.rect(8, 8, 8, 8, 1) +
        p.path('M2 12h5M17 12h5') +
        p.polygon('4,10 7,12 4,14') +
        p.polygon('20,10 17,12 20,14'),
    ),
  ],
}
