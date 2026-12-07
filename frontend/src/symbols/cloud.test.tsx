import { describe, expect, it } from 'vitest'
import licenses from '../../../docs/ICON_LICENSES.md?raw'
import { findSymbol } from './catalog'
import { aws } from './aws'
import { azure } from './azure'
import { docker } from './docker'
import { gcp } from './gcp'
import { kubernetes } from './kubernetes'
import { expectSetInSidebar, expectWellFormedSet } from './setChecks'

const CLOUD_SETS = [
  { set: aws, prefix: 'aws/' },
  { set: azure, prefix: 'azure/' },
  { set: gcp, prefix: 'gcp/' },
  { set: kubernetes, prefix: 'k8s/' },
  { set: docker, prefix: 'docker/' },
]

describe('cloud and architecture sets', () => {
  it('each set is well formed', () => {
    for (const { set, prefix } of CLOUD_SETS) {
      expectWellFormedSet(set, prefix)
    }
  })

  it('covers the generic architecture concepts', () => {
    // Every cloud vendor section needs at least compute, storage and database.
    for (const { set } of CLOUD_SETS.slice(0, 3)) {
      const names = set.symbols.map((symbol) => symbol.name)
      expect(names).toContain('Compute')
      expect(names).toContain('Storage')
      expect(names).toContain('Database')
    }
    expect(findSymbol('k8s/pod')?.name).toBe('Pod')
    expect(findSymbol('docker/container')?.name).toBe('Container')
  })

  it('finds symbols through vendor product names in tags', () => {
    expect(findSymbol('aws/storage')?.tags).toContain('s3')
    expect(findSymbol('azure/database')?.tags).toContain('sql')
    expect(findSymbol('k8s/pod')?.tags).toContain('kubernetes')
  })

  it('renders each vendor section in the sidebar', () => {
    for (const { set } of CLOUD_SETS) {
      expectSetInSidebar(set)
    }
  })

  it('records vendor licenses before shipping the sets', () => {
    // Subtask 3.5 requires each vendor's license to be checked and written
    // down in docs/ICON_LICENSES.md before the cloud sets ship.
    for (const vendor of [
      'Amazon Web Services',
      'Microsoft (Azure)',
      'Google Cloud',
      'CNCF (Kubernetes)',
      'Docker',
    ]) {
      expect(licenses).toContain(vendor)
    }
    // The sets are original artwork, so no vendor pack is embedded.
    expect(licenses).toContain('original glyphs')
  })
})
