import { BASE_URL } from '../api/client'

/** The collaboration socket URL for a project, carrying the JWT. */
export function collabUrl(projectId: string, token: string): string {
  const base = BASE_URL.replace(/^http/, 'ws') // http→ws, https→wss
  return `${base}/ws/projects/${encodeURIComponent(projectId)}?token=${encodeURIComponent(token)}`
}
