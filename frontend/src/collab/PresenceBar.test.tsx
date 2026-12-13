import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import PresenceBar from './PresenceBar'
import type { Peer } from './presence'

const PEERS: Peer[] = [
  { user: { id: 'u1', name: 'Ada Lovelace', color: '#2563eb' }, cursor: null },
  { user: { id: 'u2', name: 'grace@example.com', color: '#059669' }, cursor: { x: 1, y: 2 } },
]

describe('PresenceBar', () => {
  it('renders nothing while the editor is alone', () => {
    render(<PresenceBar peers={[]} />)
    expect(screen.queryByTestId('presence-bar')).not.toBeInTheDocument()
  })

  it('shows one labelled avatar per collaborator', () => {
    render(<PresenceBar peers={PEERS} />)

    const avatars = screen.getAllByTestId('presence-avatar')
    expect(avatars).toHaveLength(2)
    expect(avatars[0]).toHaveTextContent('AL')
    expect(avatars[0]).toHaveAttribute('title', 'Ada Lovelace')
    // jsdom serialises the inline colour to rgb().
    expect(avatars[0].getAttribute('style')).toContain('rgb(37, 99, 235)')
    expect(avatars[1]).toHaveTextContent('GR')
    expect(avatars[1].getAttribute('style')).toContain('rgb(5, 150, 105)')
  })

  it('handles a single-word name and an empty one', () => {
    render(
      <PresenceBar
        peers={[
          { user: { id: 'u3', name: 'ada', color: '#000000' }, cursor: null },
          { user: { id: 'u4', name: '  ', color: '#000000' }, cursor: null },
        ]}
      />,
    )

    const avatars = screen.getAllByTestId('presence-avatar')
    expect(avatars[0]).toHaveTextContent('AD')
    expect(avatars[1]).toHaveTextContent('?')
  })
})
