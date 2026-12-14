import { Awareness } from 'y-protocols/awareness'
import * as Y from 'yjs'
import { describe, expect, it } from 'vitest'
import { colorFor, cursorsOf, presenceFor, readPeers, samePeers, type Peer } from './presence'

const ADA = { id: 'u1', name: 'Ada', color: colorFor('u1') }
const GRACE = { id: 'u2', name: 'Grace', color: colorFor('u2') }

describe('presence', () => {
  it('gives every user a stable colour', () => {
    expect(colorFor('user-42')).toBe(colorFor('user-42'))

    const users = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']
    expect(new Set(users.map(colorFor)).size).toBeGreaterThan(1)
  })

  it('builds a readable name from the account', () => {
    expect(presenceFor({ id: 'u1', email: 'ada@example.com', full_name: 'Ada Lovelace' })).toEqual({
      ...ADA,
      name: 'Ada Lovelace',
    })
    expect(presenceFor({ id: 'u2', email: 'grace@example.com', full_name: null }).name).toBe(
      'grace',
    )
    expect(presenceFor({ id: 'u3', email: '', full_name: '   ' }).name).toBe('Anonymous')
  })

  it('reads peers, skipping ourselves and unusable states', () => {
    const awareness = new Awareness(new Y.Doc())
    awareness.states.set(awareness.clientID, { user: ADA, cursor: { x: 9, y: 9 } }) // us
    awareness.states.set(1, { user: GRACE, cursor: { x: 1, y: 2 } })
    awareness.states.set(2, { user: ADA }) // idle: no cursor yet
    awareness.states.set(3, { cursor: { x: 3, y: 4 } }) // no identity: dropped
    awareness.states.set(4, {
      user: { id: 'u3', name: 'X', color: '#fff' },
      cursor: { x: Number.NaN, y: 1 }, // not a finite point: treated as absent
    })

    const peers = readPeers(awareness)

    expect(peers.map((peer) => peer.user.id)).toEqual(['u1', 'u2', 'u3'])
    expect(peers.map((peer) => peer.cursor)).toEqual([null, { x: 1, y: 2 }, null])
  })

  it('ignores states that are not shaped like a peer', () => {
    const awareness = new Awareness(new Y.Doc())
    // Plant the shapes a badly behaved peer could actually send.
    const states = awareness.states as Map<number, unknown>
    states.set(1, null)
    states.set(2, 'nonsense')
    states.set(3, { user: { id: 7, name: 'Nope' } })
    states.set(4, { user: { id: 'ok' } }) // missing name
    states.set(5, { user: { id: 'u5', name: 'Fine', color: '#123456' }, cursor: { x: 1 } })

    const peers = readPeers(awareness)

    expect(peers).toEqual([{ user: { id: 'u5', name: 'Fine', color: '#123456' }, cursor: null }])
  })

  it('compares peer lists by what would actually be rendered', () => {
    const idle: Peer[] = [{ user: ADA, cursor: null }]
    const pointing: Peer[] = [{ user: ADA, cursor: { x: 1, y: 1 } }]

    expect(samePeers(idle, [{ user: { ...ADA }, cursor: null }])).toBe(true)
    expect(samePeers(pointing, [{ user: ADA, cursor: { x: 1, y: 1 } }])).toBe(true)
    expect(samePeers(pointing, [{ user: ADA, cursor: { x: 2, y: 1 } }])).toBe(false)
    expect(
      samePeers(pointing, [{ user: { ...ADA, name: 'Lovelace' }, cursor: { x: 1, y: 1 } }]),
    ).toBe(false)
    expect(samePeers(pointing, idle)).toBe(false)
    expect(samePeers([], [])).toBe(true)
  })

  it('keeps only the peers that are pointing at the canvas', () => {
    const peers: Peer[] = [
      { user: ADA, cursor: { x: 1, y: 2 } },
      { user: GRACE, cursor: null },
    ]

    expect(cursorsOf(peers)).toEqual([{ ...ADA, x: 1, y: 2 }])
    expect(cursorsOf([])).toEqual([])
  })
})
