/** Typed calls for the project CRUD endpoints (owner-scoped server-side). */

import type { Scene } from '../engine/types'
import { getToken } from './tokenStore'
import { apiRequest, ApiError, BASE_URL } from './client'

export interface ProjectSummary {
  id: string
  name: string
  owner_id: string
  /** Last rendered PNG (data URL) or null until the scene is drawn. */
  thumbnail: string | null
  created_at: string
  updated_at: string
}

export interface Project extends ProjectSummary {
  scene: Scene
}

export interface ProjectVersionSummary {
  id: string
  project_id: string
  created_at: string
}

export interface Share {
  id: string
  project_id: string
  token: string
  role: 'view' | 'edit'
  created_at: string
  /** URL a recipient opens to view or edit the shared project. */
  url: string
}

export interface ShareList {
  items: Share[]
}

export function listProjects(): Promise<ProjectSummary[]> {
  return apiRequest<ProjectSummary[]>('/projects')
}

export function createProject(name: string, scene?: Scene): Promise<Project> {
  return apiRequest<Project>('/projects', {
    method: 'POST',
    body: { name, scene },
  })
}

export function getProject(id: string): Promise<Project> {
  return apiRequest<Project>(`/projects/${id}`)
}

export function renameProject(id: string, name: string): Promise<Project> {
  return apiRequest<Project>(`/projects/${id}`, { method: 'PATCH', body: { name } })
}

/**
 * Persist a whole scene (what the autosave in the editor sends).
 * `thumbnail` is included only when one was generated, so a failed
 * generation never wipes a good stored thumbnail.
 */
export function updateScene(id: string, scene: Scene, thumbnail?: string): Promise<Project> {
  const body: { scene: Scene; thumbnail?: string } = { scene }
  if (thumbnail !== undefined) body.thumbnail = thumbnail
  return apiRequest<Project>(`/projects/${id}`, { method: 'PATCH', body })
}

/** Copy a project (scene + thumbnail); returns the new project. */
export function duplicateProject(id: string, name?: string): Promise<Project> {
  const body: { name?: string } = {}
  if (name !== undefined) body.name = name
  return apiRequest<Project>(`/projects/${id}/duplicate`, { method: 'POST', body })
}

export function listVersions(id: string): Promise<ProjectVersionSummary[]> {
  return apiRequest<ProjectVersionSummary[]>(`/projects/${id}/versions`)
}

export function createVersion(id: string): Promise<ProjectVersionSummary> {
  return apiRequest<ProjectVersionSummary>(`/projects/${id}/versions`, {
    method: 'POST',
    body: {},
  })
}

export function restoreVersion(id: string, versionId: string): Promise<Project> {
  return apiRequest<Project>(`/projects/${id}/versions/${versionId}/restore`, {
    method: 'POST',
    body: {},
  })
}

export async function deleteProject(id: string): Promise<void> {
  await apiRequest<void>(`/projects/${id}`, { method: 'DELETE' })
}

/** Share links (Phase 7.4). All three are owner-scoped server-side. */

export interface ShareCreate {
  role?: 'view' | 'edit'
}

export function createShare(id: string, role?: 'view' | 'edit'): Promise<Share> {
  return apiRequest<Share>(`/projects/${id}/shares`, {
    method: 'POST',
    body: { role },
  })
}

export function listShares(id: string): Promise<ShareList> {
  return apiRequest<ShareList>(`/projects/${id}/shares`)
}

export function deleteShare(id: string, shareId: string): Promise<void> {
  return apiRequest<void>(`/projects/${id}/shares/${shareId}`, { method: 'DELETE' })
}

/** Export a project's scene as a PDF and trigger a browser download. */
export async function exportProjectPdf(
  id: string,
  png: string,
  width: number,
  height: number,
): Promise<void> {
  const response = await fetch(`${BASE_URL}/projects/${id}/export/pdf`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
    },
    body: JSON.stringify({ png, width, height }),
  })
  if (!response.ok) {
    throw new ApiError(response.status, `Export failed (${response.status})`)
  }
  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${id}.pdf`
  document.body.appendChild(link)
  try {
    link.click()
  } catch {
    // jsdom and some environments don't support programmatic navigation;
    // the blob URL is still available for manual download.
  }
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
