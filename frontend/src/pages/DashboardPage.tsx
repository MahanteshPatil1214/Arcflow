/**
 * The project dashboard: list, create, rename, duplicate and delete — the
 * entry point to the editor. Every action talks to the owner-scoped CRUD
 * API; the list never contains anyone else's projects (the server
 * guarantees that), and each card shows the last rendered thumbnail.
 */

import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  createProject,
  deleteProject,
  duplicateProject,
  listProjects,
  renameProject,
  type ProjectSummary,
} from '../api/projects'
import { errorMessage } from '../auth/errorMessage'
import AccountMenu from '../components/AccountMenu'
import TemplateGallery from '../components/TemplateGallery'
import ThemeToggle from '../components/ThemeToggle'

export default function DashboardPage() {
  // null = still loading; [] = loaded and empty.
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')
  const [saving, setSaving] = useState(false)

  // Delete is two-step: the first click arms it, the second confirms.
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  // Projects currently being duplicated (ids), to disable their button.
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null)
  // The template gallery is open.
  const [templateOpen, setTemplateOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    listProjects()
      .then((loaded) => {
        if (!cancelled) setProjects(loaded)
      })
      .catch((thrown: unknown) => {
        if (!cancelled) setError(errorMessage(thrown))
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    const name = newName.trim()
    if (!name) return

    setError(null)
    setCreating(true)
    try {
      const project = await createProject(name)
      setProjects((current) => [project, ...(current ?? [])])
      setNewName('')
    } catch (thrown) {
      setError(errorMessage(thrown))
    } finally {
      setCreating(false)
    }
  }

  function startRename(project: ProjectSummary) {
    setConfirmingId(null)
    setEditingId(project.id)
    setDraftName(project.name)
  }

  async function handleSaveRename(project: ProjectSummary) {
    const name = draftName.trim()
    if (!name || name === project.name) {
      setEditingId(null)
      return
    }

    setError(null)
    setSaving(true)
    try {
      const updated = await renameProject(project.id, name)
      setProjects((current) =>
        (current ?? []).map((item) => (item.id === updated.id ? updated : item)),
      )
      setEditingId(null)
    } catch (thrown) {
      setError(errorMessage(thrown))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(project: ProjectSummary) {
    if (confirmingId !== project.id) {
      setEditingId(null)
      setConfirmingId(project.id)
      return
    }

    setError(null)
    try {
      await deleteProject(project.id)
      setProjects((current) => (current ?? []).filter((item) => item.id !== project.id))
      setConfirmingId(null)
    } catch (thrown) {
      setError(errorMessage(thrown))
    }
  }

  async function handleDuplicate(project: ProjectSummary) {
    setError(null)
    setDuplicatingId(project.id)
    try {
      const copy = await duplicateProject(project.id)
      setProjects((current) => [copy, ...(current ?? [])])
    } catch (thrown) {
      setError(errorMessage(thrown))
    } finally {
      setDuplicatingId(null)
    }
  }

  return (
    <main className="dashboard">
      <header className="dashboard-header">
        <h1>Projects</h1>
        <AccountMenu />
        <ThemeToggle />
      </header>

      <form className="dashboard-create" onSubmit={handleCreate}>
        <input
          aria-label="New project name"
          placeholder="New project name"
          value={newName}
          onChange={(event) => setNewName(event.target.value)}
          required
        />
        <button type="submit" disabled={creating || newName.trim() === ''}>
          {creating ? 'Creating…' : 'New project'}
        </button>
      </form>
      <button
        type="button"
        className="dashboard-template-button"
        disabled={creating}
        onClick={() => setTemplateOpen(true)}
      >
        Start from a template
      </button>

      {error !== null && (
        <p className="dashboard-error" role="alert">
          {error}
        </p>
      )}

      {projects === null ? (
        <p className="dashboard-status">Loading projects…</p>
      ) : projects.length === 0 ? (
        <p className="dashboard-status" data-testid="dashboard-empty">
          No projects yet — create your first one above.
        </p>
      ) : (
        <ul className="project-list">
          {projects.map((project) => (
            <li key={project.id} className="project-item">
              {editingId === project.id ? (
                <div className="project-rename">
                  <input
                    aria-label="Project name"
                    value={draftName}
                    onChange={(event) => setDraftName(event.target.value)}
                    autoFocus
                  />
                  <button
                    type="button"
                    disabled={saving || draftName.trim() === ''}
                    onClick={() => void handleSaveRename(project)}
                  >
                    {saving ? 'Saving…' : 'Save'}
                  </button>
                  <button type="button" onClick={() => setEditingId(null)}>
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                  {project.thumbnail ? (
                    <img
                      className="project-thumbnail"
                      src={project.thumbnail}
                      alt=""
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="project-thumbnail project-thumbnail-empty" aria-hidden="true">
                      No preview
                    </span>
                  )}
                  <Link className="project-name" to={`/projects/${project.id}`}>
                    {project.name}
                  </Link>
                  <div className="project-actions">
                    <button
                      type="button"
                      disabled={duplicatingId === project.id}
                      onClick={() => void handleDuplicate(project)}
                    >
                      {duplicatingId === project.id ? 'Duplicating…' : 'Duplicate'}
                    </button>
                    <button type="button" onClick={() => startRename(project)}>
                      Rename
                    </button>
                    <button
                      type="button"
                      className={
                        confirmingId === project.id ? 'project-delete armed' : 'project-delete'
                      }
                      onClick={() => void handleDelete(project)}
                    >
                      {confirmingId === project.id ? 'Confirm delete' : 'Delete'}
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <TemplateGallery open={templateOpen} onClose={() => setTemplateOpen(false)} />
    </main>
  )
}
