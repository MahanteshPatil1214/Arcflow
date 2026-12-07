/** Typed calls for the project CRUD endpoints (owner-scoped server-side). */

import type { Scene } from '../engine/types'
import { apiRequest } from './client'

export interface ProjectSummary {
  id: string
  name: string
  owner_id: string
  created_at: string
  updated_at: string
}

export interface Project extends ProjectSummary {
  scene: Scene
}

export function listProjects(): Promise<ProjectSummary[]> {
  return apiRequest<ProjectSummary[]>('/projects')
}

export function createProject(name: string): Promise<Project> {
  return apiRequest<Project>('/projects', { method: 'POST', body: { name } })
}

export function getProject(id: string): Promise<Project> {
  return apiRequest<Project>(`/projects/${id}`)
}

export function renameProject(id: string, name: string): Promise<Project> {
  return apiRequest<Project>(`/projects/${id}`, { method: 'PATCH', body: { name } })
}

/** Persist a whole scene (what the autosave in the editor sends). */
export function updateScene(id: string, scene: Scene): Promise<Project> {
  return apiRequest<Project>(`/projects/${id}`, { method: 'PATCH', body: { scene } })
}

export async function deleteProject(id: string): Promise<void> {
  await apiRequest<void>(`/projects/${id}`, { method: 'DELETE' })
}
