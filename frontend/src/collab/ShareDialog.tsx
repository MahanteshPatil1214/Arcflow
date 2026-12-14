/**
 * Share dialog (Phase 7.4): create view/edit links for the project, copy
 * them to the clipboard, and revoke links. Only the project owner can do
 * any of this — the server enforces it.
 */

import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from '../auth/errorMessage'
import { createShare, deleteShare, listShares, type Share } from '../api/projects'

export default function ShareDialog({
  projectId,
  open,
  onClose,
}: {
  projectId: string
  open: boolean
  onClose: () => void
}) {
  const [shares, setShares] = useState<Share[]>([])
  const [creating, setCreating] = useState(false)
  const [role, setRole] = useState<'view' | 'edit'>('view')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    listShares(projectId)
      .then((listed) => {
        if (!cancelled) {
          setShares(listed.items)
          setError(null)
        }
      })
      .catch((thrown: unknown) => {
        if (!cancelled) setError(`Could not load shares: ${errorMessage(thrown)}`)
      })
    return () => {
      cancelled = true
    }
  }, [open, projectId])

  const create = useCallback(async () => {
    setError(null)
    setCreating(true)
    try {
      const next = await createShare(projectId, role)
      setShares((current) => [next, ...current])
      setRole('view')
    } catch (thrown: unknown) {
      setError(`Could not create link: ${errorMessage(thrown)}`)
    } finally {
      setCreating(false)
    }
  }, [projectId, role])

  const revoke = useCallback(
    async (shareId: string) => {
      setError(null)
      try {
        await deleteShare(projectId, shareId)
        setShares((current) => current.filter((share) => share.id !== shareId))
      } catch (thrown: unknown) {
        setError(`Could not revoke link: ${errorMessage(thrown)}`)
      }
    },
    [projectId],
  )

  const copy = (url: string) => {
    navigator.clipboard.writeText(url)
    setError("Link copied")
    setTimeout(() => setError(null), 1500)
  }

  if (!open) return null

  return (
    <div className="share-dialog-overlay" onClick={onClose}>
      <div className="share-dialog" onClick={(event) => event.stopPropagation()}>
        <h2>Share project</h2>
        <p>
          Anyone with the link can open this project. A <b>view</b> link
          lets them see the diagram; an <b>edit</b> link also lets them
          change it. Links can be revoked at any time.
        </p>

        {error && (
          <p className="dialog-error" role="alert">
            {error}
          </p>
        )}

        <div className="share-form">
          <label>
            <span>New link role</span>
            <select
              value={role}
              onChange={(event) => setRole((event.target.value as 'view' | 'edit'))}
              disabled={creating}
            >
              <option value="view">View only</option>
              <option value="edit">View and edit</option>
            </select>
          </label>
          <button
            type="button"
            className="share-create"
            disabled={creating}
            onClick={create}
          >
            {creating ? 'Creating…' : 'Create link'}
          </button>
        </div>

        <h3>Live links</h3>
        {shares.length === 0 ? (
          <p>No links yet. Create one above.</p>
        ) : (
          <ul className="share-list">
            {shares.map((share) => (
              <li key={share.id} className="share-item">
                <span
                  className={`share-role share-role-${share.role}`}
                  data-testid="share-role"
                >
                  {share.role}
                </span>
                <time>{new Date(share.created_at).toLocaleString()}</time>
                <div className="share-link">
                  <input readOnly value={share.url} />
                  <button type="button" className="share-copy" onClick={() => copy(share.url)}>
                    Copy
                  </button>
                </div>
                <button
                  type="button"
                  className="share-revoke"
                  aria-label="Revoke link"
                  onClick={() => revoke(share.id)}
                >
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        )}

        <button type="button" className="share-close" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}