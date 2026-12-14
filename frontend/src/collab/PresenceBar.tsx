/**
 * The collaborator avatars in the editor header (Phase 7.3): one coloured
 * chip per other browser in the room, so you can tell at a glance who
 * else has this project open. Renders nothing while you are alone.
 */

import type { Peer } from './presence'

export default function PresenceBar({ peers }: { peers: Peer[] }) {
  if (peers.length === 0) return null
  return (
    <div className="presence-bar" data-testid="presence-bar" aria-label="Collaborators">
      {peers.map((peer) => (
        <span
          key={peer.user.id}
          className="presence-avatar"
          data-testid="presence-avatar"
          title={peer.user.name}
          style={{ background: peer.user.color }}
        >
          {initials(peer.user.name)}
        </span>
      ))}
    </div>
  )
}

/** "Ada Lovelace" -> "AL", "ada@example.com" -> "AD". */
function initials(name: string): string {
  const base = name.trim().split('@')[0]
  const parts = base.split(/[\s._-]+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  const last = parts[parts.length - 1]
  return `${parts[0][0]}${last[0]}`.toUpperCase()
}
