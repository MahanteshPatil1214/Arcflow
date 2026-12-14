/**
 * The editor route: loads the project (name + scene), hands the scene to
 * the canvas, autosaves committed changes (scene + thumbnail), and keeps
 * a version history the user can snapshot and restore from.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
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
import { useAuth } from '../auth/context'
import AccountMenu from '../components/AccountMenu'
import PresenceBar from '../collab/PresenceBar'
import ShareDialog from '../collab/ShareDialog'
import ShortcutHelp from '../components/ShortcutHelp'
import ThemeToggle from '../components/ThemeToggle'
import { cursorsOf, presenceFor, type Peer } from '../collab/presence'
import { useCollab } from '../collab/useCollab'
import Canvas from '../engine/Canvas'
import type { Element, Point } from '../engine/types'
import AiPanel from '../ai/AiPanel'
import type { GeneratedDiagram } from '../ai/api'
import CodePanel from '../dsl/CodePanel'
import { useAutosave, type SaveStatus } from '../hooks/useAutosave'
import { generateThumbnail, renderSceneToPng } from '../thumbnails/generateThumbnail'
import { exportProjectPdf } from '../api/projects'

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
  // The AI prompt panel: mutually exclusive with the code view.
  const [aiOpen, setAiOpen] = useState(false)
  // The share dialog (Phase 7.4): create and manage view/edit links.
  const [shareOpen, setShareOpen] = useState(false)
  // The shortcut help dialog (Phase 8.2).
  const [shortcutOpen, setShortcutOpen] = useState(false)
  // A scene that arrived from another browser (Phase 7.2): handed to the
  // canvas as a prop, which applies it without echoing back.
  const [syncedElements, setSyncedElements] = useState<Element[] | null>(null)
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

  // Open shortcut help with `?` (Phase 8.2).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        setShortcutOpen(true)
      }
    }
    if (projectId) window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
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

  /** A scene from another browser: show it and autosave it (Phase 7.2). */
  const handleRemoteScene = useCallback(
    (elements: Element[]) => {
      setSyncedElements(elements)
      queue(elements, generateThumbnail(elements) ?? undefined)
    },
    [queue],
  )

  // Presence (Phase 7.3): who else is here, and where their pointer is.
  const { user } = useAuth()
  const presence = useMemo(() => (user === null ? null : presenceFor(user)), [user])
  const [peers, setPeers] = useState<Peer[]>([])
  const handlePeers = useCallback((next: Peer[]) => setPeers(next), [])

  const collab = useCollab({
    projectId,
    user: presence,
    onScene: handleRemoteScene,
    onPeers: handlePeers,
  })
  const handleCursor = useCallback((point: Point | null) => collab.setCursor(point), [collab])
  const cursors = useMemo(() => cursorsOf(peers), [peers])

  const handleElementsChange = useCallback(
    (elements: Element[]) => {
      collab.write(elements)
      queue(elements, generateThumbnail(elements) ?? undefined)
    },
    [collab, queue],
  )

  /**
   * Replace the canvas scene with a generated diagram (Phases 5.6 and 6.3):
   * the new scene gets autosaved — the overwritten state is checkpointed
   * into version history by the usual save path — and the canvas remounts.
   * The shared collaboration document learns about it too (Phase 7.2).
   */
  const applyGenerated = useCallback(
    (elements: Element[]) => {
      collab.write(elements)
      const scene = { elements }
      setProject((current) => (current === null ? current : { ...current, scene }))
      // The remounted canvas starts with `appliedSync` cleared, so a stale
      // remote scene must go too or it would be applied over this one.
      setSyncedElements(null)
      setCanvasKey((key) => key + 1) // remount the canvas with the new scene
      queue(elements, generateThumbnail(elements) ?? undefined)
    },
    [collab, queue],
  )

  /** One-way code-to-canvas sync (Phase 5.6): the last valid diagram wins. */
  const handleGenerate = useCallback(
    (elements: Element[]) => {
      applyGenerated(elements)
      setCodeOpen(false)
    },
    [applyGenerated],
  )

  /**
   * AI generation (Phase 6.3): the validated source also lands in the Code
   * view's per-project draft, so opening Code shows exactly what was made.
   */
  const handleAiGenerated = useCallback(
    (diagram: GeneratedDiagram) => {
      if (projectId) localStorage.setItem(`arcflow.dsl.${projectId}`, diagram.source)
      applyGenerated(diagram.elements)
      setAiOpen(false)
    },
    [applyGenerated, projectId],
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

  const handleExport = useCallback(async () => {
    if (!projectId || project === null) return
    setBusy(true)
    setHistoryError(null)
    try {
      const rendered = renderSceneToPng(project.scene.elements)
      if (!rendered) throw new Error('Could not render the scene')
      await exportProjectPdf(projectId, rendered.png, rendered.width, rendered.height)
    } catch (thrown: unknown) {
      setHistoryError(errorMessage(thrown))
    } finally {
      setBusy(false)
    }
  }, [projectId, project, setBusy, setHistoryError])

  const handleRestore = useCallback(
    async (versionId: string) => {
      if (!projectId) return
      setBusy(true)
      setHistoryError(null)
      try {
        const restored = await restoreVersion(projectId, versionId)
        reset() // drop local edits that would overwrite the restored scene
        setProject(restored)
        collab.write(restored.scene.elements) // peers converge on it too
        setSyncedElements(null) // never re-apply a stale remote scene below
        setCanvasKey((key) => key + 1)
        await loadVersions() // the pre-restore snapshot appears here
      } catch (thrown: unknown) {
        setHistoryError(errorMessage(thrown))
      } finally {
        setBusy(false)
      }
    },
    [projectId, collab, reset, loadVersions],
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
          onClick={() => {
            setAiOpen(false)
            setCodeOpen(true)
          }}
        >
          Code
        </button>
        <button
          type="button"
          className="header-action"
          data-testid="open-ai"
          onClick={() => {
            setCodeOpen(false)
            setAiOpen(true)
          }}
        >
          AI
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
        <button type="button" className="header-action" onClick={() => setShareOpen(true)}>
          Share
        </button>
        <button
          type="button"
          className="header-action"
          onClick={handleExport}
          data-testid="export-pdf"
        >
          Export PDF
        </button>
        <button type="button" className="header-action" onClick={() => setShortcutOpen(true)}>
          Shortcuts
        </button>
        <ThemeToggle />
        <PresenceBar peers={peers} />
        <AccountMenu />
      </header>

      {shareOpen && (
        <ShareDialog projectId={projectId} open={shareOpen} onClose={() => setShareOpen(false)} />
      )}

      {shortcutOpen && <ShortcutHelp open={shortcutOpen} onClose={() => setShortcutOpen(false)} />}

      <Canvas
        key={canvasKey}
        scene={project.scene}
        syncedElements={syncedElements}
        cursors={cursors}
        onCursorMove={handleCursor}
        onElementsChange={handleElementsChange}
      />

      {codeOpen && projectId && (
        <CodePanel
          projectId={projectId}
          onClose={() => setCodeOpen(false)}
          onGenerate={handleGenerate}
        />
      )}

      {aiOpen && <AiPanel onClose={() => setAiOpen(false)} onGenerated={handleAiGenerated} />}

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
