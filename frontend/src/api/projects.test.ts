import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './client'
import { clearToken, setToken } from './tokenStore'
import { createProject, deleteProject, listProjects, renameProject } from './projects'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const SUMMARY = {
  id: 'p1',
  name: 'Diagram',
  owner_id: 'u1',
  created_at: '2026-12-07T00:00:00Z',
  updated_at: '2026-12-07T00:00:00Z',
}

describe('projects api', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    localStorage.clear()
    setToken('jwt-token')
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearToken()
  })

  it('lists my projects with the bearer token', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, [SUMMARY]))

    const projects = await listProjects()

    expect(projects).toEqual([SUMMARY])
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url.endsWith('/projects')).toBe(true)
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-token')
  })

  it('creates a project from a name', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { ...SUMMARY, scene: { elements: [] } }))

    const project = await createProject('New diagram')

    expect(project.scene).toEqual({ elements: [] })
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ name: 'New diagram' }))
  })

  it('renames via PATCH', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ...SUMMARY, name: 'Renamed' }))

    const project = await renameProject('p1', 'Renamed')

    expect(project.name).toBe('Renamed')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url.endsWith('/projects/p1')).toBe(true)
    expect(init.method).toBe('PATCH')
    expect(init.body).toBe(JSON.stringify({ name: 'Renamed' }))
  })

  it('deletes with DELETE and tolerates the 204', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    await expect(deleteProject('p1')).resolves.toBeUndefined()

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url.endsWith('/projects/p1')).toBe(true)
    expect(init.method).toBe('DELETE')
  })

  it('surfaces a 404 with the backend detail', async () => {
    fetchMock.mockResolvedValue(jsonResponse(404, { detail: 'Project not found' }))

    await expect(listProjects()).rejects.toBeInstanceOf(ApiError)
    fetchMock.mockResolvedValue(jsonResponse(404, { detail: 'Project not found' }))
    await expect(renameProject('missing', 'x')).rejects.toMatchObject({
      status: 404,
      message: 'Project not found',
    })
  })
})
