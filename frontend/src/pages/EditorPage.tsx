/**
 * The editor route: loads the project (name + scene), hands the scene to
 * the canvas, and autosaves committed changes back to the server.
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getProject, type Project } from '../api/projects'
import { errorMessage } from '../auth/errorMessage'
import AccountMenu from '../components/AccountMenu'
import Canvas from '../engine/Canvas'
import type { Element } from '../engine/types'
import { useAutosave, type SaveStatus } from '../hooks/useAutosave'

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

export default function EditorPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const [project, setProject] = useState<Project | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState<string | null>(null)
  const { status: saveStatus, queue, retry } = useAutosave(projectId ?? '')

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

  const handleElementsChange = useCallback((elements: Element[]) => queue(elements), [queue])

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
        <AccountMenu />
      </header>
      <Canvas scene={project.scene} onElementsChange={handleElementsChange} />
    </>
  )
}
