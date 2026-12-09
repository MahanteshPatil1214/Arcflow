/**
 * The editor route: loads the project (name + scene), hands the scene to
 * the canvas, autosaves committed changes (scene + thumbnail), and keeps
 * a version history the user can snapshot and restore from.
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  createVersion,
  getProject,
  listVersions,
  restoreVersion,
  type Project,
  type ProjectVersionSummary,
} from '../api/projects'
import { errorMessage } from '../auth/errorMessage'
import AccountMenu from '../components/AccountMenu'
import Canvas from '../engine/Canvas'
import type { Element } from '../engine/types'
import CodePanel from '../dsl/CodePanel'
import { useAutosave, type SaveStatus } from '../hooks/useAutosave'
import { generateThumbnail } from '../thumbnails/generateThumbnail'

type Status = 'loading' | 'ready' | 'error'

const SAVE_LABELS: Record<SaveStatus, string> = {
  saved: 'All changes saved',
  dirty: 'Unsaved changes',
  saving: 'Saving…',
  error: 'Save failed',
}

/** Error/missing states, shared by the load failure and a route without id. */
function editorState(message: string): ReactNode {
  return (
    <main className="editor-state">
      <p className="dashboard-error" role="alert">
        {message}
      </p>
      <Link to="/projects">Back to projects</Link>
    </main>
  )
}

function formatVersionTime(value: string): string {
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleString()
}

export default function EditorPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const [project, setProject] = useState<Project | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState<string | null>(null)
  const { status: saveStatus, queue, retry, flush, reset } = useAutosave(projectId ?? '')
  // Bumped after a restore so the canvas remounts with the new scene.
  const [canvasKey, setCanvasKey] = useState(0)

  const [showHistory, setShowHistory] = useState(false)
  // The code view overlays the canvas, which stays mounted underneath so
  // returning to it cannot lose in-progress edits.
  const [codeOpen, setCodeOpen] = useState(false)
  const [versions, setVersions] = useState<ProjectVersionSummary[] | null>(null)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!projectId) return // handled at render time below

    let cancelled = false
    getProject(projectId)
      .then((loaded) => {
        if (cancelled) return
        setProject(loaded)
        setStatus('ready')
      })
      .catch((thrown: unknown) => {
        if (cancelled) return
        setError(errorMessage(thrown))
        setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [projectId])

  const loadVersions = useCallback(async () => {
    if (!projectId) return
    setHistoryError(null)
    try {
      setVersions(await listVersions(projectId))
    } catch (thrown: unknown) {
      setHistoryError(errorMessage(thrown))
    }
  }, [projectId])

  const handleElementsChange = useCallback(
    (elements: Element[]) => {
      queue(elements, generateThumbnail(elements) ?? undefined)
    },
    [queue],
  )

  /**
   * One-way code-to-canvas sync (Phase 5.6): the parsed diagram replaces
   * the whole scene, gets autosaved (the overwritten state is checkpointed
   * into version history by the usual save path), and the canvas takes over.
   */
  const handleGenerate = useCallback(
    (elements: Element[]) => {
      const scene = { elements }
      setProject((current) => (current === null ? current : { ...current, scene }))
      setCanvasKey((key) => key + 1) // remount the canvas with the new scene
      queue(elements, generateThumbnail(elements) ?? undefined)
      setCodeOpen(false)
    },
    [queue],
  )

  const handleSaveVersion = useCallback(async () => {
    if (!projectId) return
    setBusy(true)
    setHistoryError(null)
    try {
      await flush() // the snapshot should include the latest local edits
      await createVersion(projectId)
      if (showHistory) await loadVersions()
    } catch (thrown: unknown) {
      setHistoryError(errorMessage(thrown))
    } finally {
      setBusy(false)
    }
  }, [projectId, flush, showHistory, loadVersions])

  const handleRestore = useCallback(
    async (versionId: string) => {
      if (!projectId) return
      setBusy(true)
      setHistoryError(null)
      try {
        const restored = await restoreVersion(projectId, versionId)
        reset() // drop local edits that would overwrite the restored scene
        setProject(restored)
        setCanvasKey((key) => key + 1)
        await loadVersions() // the pre-restore snapshot appears here
      } catch (thrown: unknown) {
        setHistoryError(errorMessage(thrown))
      } finally {
        setBusy(false)
      }
    },
    [projectId, reset, loadVersions],
  )

  // A route without an id can never load; say so without an effect.
  if (!projectId) return editorState('Project not found')

  if (status === 'loading') {
    return <p className="route-loading">Loading project…</p>
  }

  if (status === 'error' || project === null) {
    return editorState(error ?? 'Project not found')
  }

  return (
    <>
      <header className="editor-header">
        <Link to="/projects">← Projects</Link>
        <h1>{project.name}</h1>
        <span
          className={`save-state save-state-${saveStatus}`}
          data-testid="save-state"
          role="status"
        >
          {SAVE_LABELS[saveStatus]}
        </span>
        {saveStatus === 'error' && (
          <button type="button" className="save-retry" onClick={retry}>
            Retry save
          </button>
        )}
        <button
          type="button"
          className="header-action"
          onClick={() => void handleSaveVersion()}
          disabled={busy}
        >
          Save version
        </button>
        <button
          type="button"
          className="header-action"
          data-testid="open-code"
          onClick={() => setCodeOpen(true)}
        >
          Code
        </button>
        <button
          type="button"
          className="header-action"
          aria-expanded={showHistory}
          onClick={() => {
            if (showHistory) {
              setShowHistory(false)
              return
            }
            setShowHistory(true)
            void loadVersions()
          }}
        >
          History
        </button>
        <AccountMenu />
      </header>

      <Canvas key={canvasKey} scene={project.scene} onElementsChange={handleElementsChange} />

      {codeOpen && projectId && (
        <CodePanel
          projectId={projectId}
          onClose={() => setCodeOpen(false)}
          onGenerate={handleGenerate}
        />
      )}

      {showHistory && (
        <aside className="version-panel" data-testid="version-panel">
          <div className="version-panel-header">
            <h2>Version history</h2>
            <button
              type="button"
              className="header-action"
              aria-label="Close history"
              onClick={() => setShowHistory(false)}
            >
              ×
            </button>
          </div>
          {historyError !== null && (
            <p className="dashboard-error" role="alert">
              {historyError}
            </p>
          )}
          {versions === null ? (
            <p className="dashboard-status">Loading versions…</p>
          ) : versions.length === 0 ? (
            <p className="dashboard-status" data-testid="versions-empty">
              No versions yet — “Save version” snapshots the current state.
            </p>
          ) : (
            <>
              <ul className="version-list">
                {versions.map((version) => (
                  <li key={version.id} className="version-item">
                    <time dateTime={version.created_at}>
                      {formatVersionTime(version.created_at)}
                    </time>
                    <button
                      type="button"
                      className="header-action"
                      onClick={() => void handleRestore(version.id)}
                      disabled={busy}
                    >
                      Restore
                    </button>
                  </li>
                ))}
              </ul>
              <p className="version-note">
                Restoring snapshots the state it replaces, so a restore can itself be undone.
              </p>
            </>
          )}
        </aside>
      )}
    </>
  )
}
