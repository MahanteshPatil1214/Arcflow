/**
 * The editor route: loads the project (name + scene) and hands the scene
 * to the canvas. Autosave arrives in Phase 4.6.
 */

import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getProject, type Project } from '../api/projects'
import { errorMessage } from '../auth/errorMessage'
import AccountMenu from '../components/AccountMenu'
import Canvas from '../engine/Canvas'

type Status = 'loading' | 'ready' | 'error'

export default function EditorPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const [project, setProject] = useState<Project | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState<string | null>(null)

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

  // A route without an id can never load; say so without an effect.
  if (!projectId) {
    return (
      <main className="editor-state">
        <p className="dashboard-error" role="alert">
          Project not found
        </p>
        <Link to="/projects">Back to projects</Link>
      </main>
    )
  }

  if (status === 'loading') {
    return <p className="route-loading">Loading project…</p>
  }

  if (status === 'error' || project === null) {
    return (
      <main className="editor-state">
        <p className="dashboard-error" role="alert">
          {error ?? 'Project not found'}
        </p>
        <Link to="/projects">Back to projects</Link>
      </main>
    )
  }

  return (
    <>
      <header className="editor-header">
        <Link to="/projects">← Projects</Link>
        <h1>{project.name}</h1>
        <AccountMenu />
      </header>
      <Canvas scene={project.scene} />
    </>
  )
}
