import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken } from '../api/tokenStore'
import { AuthProvider } from '../auth/AuthProvider'
import EditorPage from './EditorPage'

/** Props the editor handed to the canvas, captured by the stub below. */
const canvas = vi.hoisted(() => ({
  scene: null as unknown,
  onElementsChange: null as ((elements: unknown[]) => void) | null,
}))

vi.mock('../engine/Canvas', () => ({
  default: (props: { scene: unknown; onElementsChange?: (elements: unknown[]) => void }) => {
    canvas.scene = props.scene
    canvas.onElementsChange = props.onElementsChange ?? null
    return <div data-testid="canvas" />
  },
}))

// The editor renders a PNG thumbnail with every autosave; jsdom has no
// canvas, so the generator is stubbed with a fixed data URL.
vi.mock('../thumbnails/generateThumbnail', () => ({
  generateThumbnail: () => 'data:image/png;base64,THUMB',
}))

const PROJECT = {
  id: 'p1',
  name: 'My diagram',
  owner_id: 'u1',
  created_at: '2026-12-07T00:00:00Z',
  updated_at: '2026-12-07T00:00:00Z',
  scene: { elements: [{ id: 'saved-element' }] },
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderEditor() {
  return render(
    <MemoryRouter initialEntries={['/projects/p1']}>
      <AuthProvider>
        <Routes>
          <Route path="/projects/:projectId" element={<EditorPage />} />
          <Route path="/projects" element={<div data-testid="dashboard" />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

/** The one PATCH call the autosave made, if any. */
function patchCalls(fetchMock: ReturnType<typeof vi.fn>) {
  return fetchMock.mock.calls.filter(([, init]) => (init as RequestInit)?.method === 'PATCH')
}

describe('EditorPage', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    localStorage.clear()
    canvas.scene = null
    canvas.onElementsChange = null
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    clearToken()
  })

  it('loads the project and opens the canvas with its saved scene', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, PROJECT)))

    renderEditor()

    expect(await screen.findByRole('heading', { name: 'My diagram' })).toBeInTheDocument()
    expect(screen.getByTestId('canvas')).toBeInTheDocument()
    // A reload hands the persisted scene straight to the canvas.
    expect(canvas.scene).toEqual(PROJECT.scene)
    expect(screen.getByRole('link', { name: '← Projects' })).toHaveAttribute('href', '/projects')
    expect(screen.getByTestId('save-state')).toHaveTextContent('All changes saved')
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url.endsWith('/projects/p1')).toBe(true)
  })

  it('shows a loading state until the project arrives', async () => {
    fetchMock.mockReturnValue(new Promise(() => {})) // never resolves

    renderEditor()

    expect(await screen.findByText('Loading project…')).toBeInTheDocument()
    expect(screen.queryByTestId('canvas')).not.toBeInTheDocument()
  })

  it('shows a friendly error for a missing project', async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(jsonResponse(404, { detail: 'Project not found' })),
    )

    renderEditor()

    expect(await screen.findByRole('alert')).toHaveTextContent('Project not found')
    expect(screen.getByRole('link', { name: 'Back to projects' })).toHaveAttribute(
      'href',
      '/projects',
    )
    expect(screen.queryByTestId('canvas')).not.toBeInTheDocument()
  })

  it('autosaves committed changes and reports the indicator states', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, PROJECT)))
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    const elements = [{ id: 'e1', type: 'rectangle' }]
    act(() => canvas.onElementsChange?.(elements))

    expect(screen.getByTestId('save-state')).toHaveTextContent('Unsaved changes')

    await waitFor(
      () => expect(screen.getByTestId('save-state')).toHaveTextContent('All changes saved'),
      { timeout: 4000 },
    )

    const patches = patchCalls(fetchMock)
    expect(patches).toHaveLength(1)
    const [, init] = patches[0] as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({
      scene: { elements },
      thumbnail: 'data:image/png;base64,THUMB',
    })
  })

  it('offers a retry after a failed save', async () => {
    let patchAttempts = 0
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        patchAttempts += 1
        if (patchAttempts === 1) {
          return Promise.resolve(jsonResponse(500, { detail: 'Database hiccup' }))
        }
      }
      return Promise.resolve(jsonResponse(200, PROJECT))
    })
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    await act(async () => {
      canvas.onElementsChange?.([{ id: 'e1' }])
    })

    expect(await screen.findByText('Save failed', {}, { timeout: 4000 })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retry save' }))

    await waitFor(
      () => expect(screen.getByTestId('save-state')).toHaveTextContent('All changes saved'),
      { timeout: 4000 },
    )
    expect(patchCalls(fetchMock).length).toBeGreaterThanOrEqual(2)
  })

  /** Routes the version endpoints on top of the plain project GET. */
  function versionRoutes(
    fetchMock: ReturnType<typeof vi.fn>,
    { versions, restore }: { versions: unknown[]; restore?: unknown },
  ) {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET'
      if (method === 'POST' && url.endsWith('/restore')) {
        return Promise.resolve(jsonResponse(200, restore ?? PROJECT))
      }
      if (method === 'POST' && url.endsWith('/versions')) {
        return Promise.resolve(
          jsonResponse(201, {
            id: 'v2',
            project_id: 'p1',
            created_at: '2026-12-07T02:00:00Z',
          }),
        )
      }
      if (url.endsWith('/versions')) {
        return Promise.resolve(jsonResponse(200, versions))
      }
      return Promise.resolve(jsonResponse(200, PROJECT))
    })
  }

  it('saves an explicit version of the current state', async () => {
    versionRoutes(fetchMock, { versions: [] })
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })
    await userEvent.click(screen.getByRole('button', { name: 'History' }))
    expect(await screen.findByTestId('versions-empty')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Save version' }))

    // The snapshot request is a plain POST to /projects/p1/versions.
    const post = fetchMock.mock.calls.find(
      ([url, init]) =>
        (init as RequestInit)?.method === 'POST' && (url as string).endsWith('/versions'),
    )
    expect(post).toBeDefined()
    const [, init] = post as [string, RequestInit]
    expect(init.body).toBe('{}')
  })

  it('lists the history and restores a snapshot into the canvas', async () => {
    const restoredScene = { elements: [{ id: 'old-element' }] }
    versionRoutes(fetchMock, {
      versions: [
        { id: 'v1', project_id: 'p1', created_at: '2026-12-07T01:00:00Z' },
        { id: 'v2', project_id: 'p1', created_at: '2026-12-07T02:00:00Z' },
      ],
      restore: { ...PROJECT, scene: restoredScene },
    })
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    await userEvent.click(screen.getByRole('button', { name: 'History' }))
    expect(await screen.findByTestId('version-panel')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Restore' })).toHaveLength(2)

    await userEvent.click(screen.getAllByRole('button', { name: 'Restore' })[0])

    await waitFor(() => expect(canvas.scene).toEqual(restoredScene))
    // The panel reloads so the pre-restore snapshot shows up.
    const restoreCalls = fetchMock.mock.calls.filter(
      ([url, init]) =>
        (init as RequestInit)?.method === 'POST' && (url as string).endsWith('/restore'),
    )
    expect(restoreCalls).toHaveLength(1)
    expect(restoreCalls[0][0]).toContain('/versions/v1/restore')
  })

  it('surfaces a failed restore without losing the panel', async () => {
    versionRoutes(fetchMock, {
      versions: [{ id: 'v1', project_id: 'p1', created_at: '2026-12-07T01:00:00Z' }],
    })
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'POST' && url.endsWith('/restore')) {
        return Promise.resolve(jsonResponse(404, { detail: 'Version not found' }))
      }
      if (url.endsWith('/versions')) {
        return Promise.resolve(
          jsonResponse(200, [{ id: 'v1', project_id: 'p1', created_at: '2026-12-07T01:00:00Z' }]),
        )
      }
      return Promise.resolve(jsonResponse(200, PROJECT))
    })
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    await userEvent.click(screen.getByRole('button', { name: 'History' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Restore' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Version not found')
    expect(screen.getByTestId('version-panel')).toBeInTheDocument()
    expect(canvas.scene).toEqual(PROJECT.scene) // untouched
  })
})
