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
  syncedElements: null as unknown,
  cursors: null as unknown,
  onElementsChange: null as ((elements: unknown[]) => void) | null,
  onCursorMove: null as ((point: unknown) => void) | null,
}))

// The collaboration hook (Phases 7.2 and 7.3) is stubbed: tests drive its
// edges directly — `write` for local edits, `onScene` for remote scenes,
// `onPeers` for presence.
const collab = vi.hoisted(() => ({
  write: vi.fn(),
  setCursor: vi.fn(),
  onScene: null as ((elements: unknown[]) => void) | null,
  onPeers: null as ((peers: unknown[]) => void) | null,
}))

vi.mock('../collab/useCollab', () => ({
  useCollab: (options: {
    projectId?: string
    user?: unknown
    onScene: (elements: unknown[]) => void
    onPeers?: (peers: unknown[]) => void
  }) => {
    collab.onScene = options.onScene
    collab.onPeers = options.onPeers ?? null
    return { write: collab.write, setCursor: collab.setCursor }
  },
}))

vi.mock('../engine/Canvas', () => ({
  default: (props: {
    scene: unknown
    syncedElements?: unknown
    cursors?: unknown
    onCursorMove?: (point: unknown) => void
    onElementsChange?: (elements: unknown[]) => void
  }) => {
    canvas.scene = props.scene
    canvas.syncedElements = props.syncedElements ?? null
    canvas.cursors = props.cursors ?? null
    canvas.onCursorMove = props.onCursorMove ?? null
    canvas.onElementsChange = props.onElementsChange ?? null
    return <div data-testid="canvas" />
  },
}))

// The editor renders a PNG thumbnail with every autosave; jsdom has no
// canvas, so the generator is stubbed with a fixed data URL.
vi.mock('../thumbnails/generateThumbnail', () => ({
  generateThumbnail: () => 'data:image/png;base64,THUMB',
  renderSceneToPng: () => ({
    png: 'data:image/png;base64,RENDERED',
    width: 400,
    height: 300,
  }),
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
    canvas.syncedElements = null
    canvas.cursors = null
    canvas.onElementsChange = null
    canvas.onCursorMove = null
    collab.write.mockClear()
    collab.setCursor.mockClear()
    collab.onScene = null
    collab.onPeers = null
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

  it('streams committed changes into the collaboration document', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, PROJECT)))
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    const elements = [{ id: 'e1', type: 'rectangle' }]
    act(() => canvas.onElementsChange?.(elements))

    expect(collab.write).toHaveBeenCalledWith(elements)
  })

  it('applies a scene from another browser and autosaves it', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, PROJECT)))
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    const remote = [{ id: 'remote-1', type: 'rectangle' }]
    act(() => collab.onScene?.(remote))

    // The canvas receives the scene as a prop and the save picks it up.
    expect(canvas.syncedElements).toEqual(remote)
    await waitFor(
      () => expect(screen.getByTestId('save-state')).toHaveTextContent('All changes saved'),
      { timeout: 4000 },
    )
    const patches = patchCalls(fetchMock)
    expect(patches).toHaveLength(1)
    const [, init] = patches[0] as [string, RequestInit]
    expect(JSON.parse(init.body as string).scene).toEqual({ elements: remote })
  })

  it('shows collaborators as avatars and hands their cursors to the canvas', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, PROJECT)))
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    // Alone: no avatar strip, no cursors.
    expect(screen.queryByTestId('presence-bar')).not.toBeInTheDocument()
    expect(canvas.cursors).toEqual([])

    const grace = {
      user: { id: 'u2', name: 'Grace', color: '#059669' },
      cursor: { x: 12, y: 34 },
    }
    const idle = { user: { id: 'u3', name: 'Ada', color: '#2563eb' }, cursor: null }
    act(() => collab.onPeers?.([grace, idle]))

    expect(screen.getByTestId('presence-bar')).toBeInTheDocument()
    expect(screen.getAllByTestId('presence-avatar')).toHaveLength(2)
    // Only the peer actually pointing at the canvas becomes a cursor.
    expect(canvas.cursors).toEqual([{ id: 'u2', name: 'Grace', color: '#059669', x: 12, y: 34 }])
  })

  it('forwards pointer moves into the collaboration layer', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, PROJECT)))
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    expect(canvas.onCursorMove).toEqual(expect.any(Function))
    act(() => canvas.onCursorMove?.({ x: 5, y: 6 }))
    expect(collab.setCursor).toHaveBeenCalledWith({ x: 5, y: 6 })

    act(() => canvas.onCursorMove?.(null))
    expect(collab.setCursor).toHaveBeenCalledWith(null)
  })

  it('exports the scene as a PDF', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, PROJECT)))
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    await userEvent.click(screen.getByTestId('export-pdf'))

    await waitFor(() => {
      const exportCalls = fetchMock.mock.calls.filter(([url]) =>
        (url as string).endsWith('/export/pdf'),
      )
      expect(exportCalls).toHaveLength(1)
      const [, init] = exportCalls[0] as [string, RequestInit]
      const body = JSON.parse(init.body as string)
      expect(body.png).toBe('data:image/png;base64,RENDERED')
      expect(body.width).toBe(400)
      expect(body.height).toBe(300)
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

  /** One node as the parse endpoint returns it, ready for the preview. */
  const PREVIEW_NODE = {
    id: 'a',
    type: 'rectangle',
    x: 0,
    y: 0,
    w: 160,
    h: 48,
    rotation: 0,
    text: 'API Gateway',
    style: {
      stroke: '#0f172a',
      fill: '#ffffff',
      strokeWidth: 2,
      opacity: 1,
      fontFamily: 'system-ui',
      fontSize: 16,
      textAlign: 'center',
    },
  }

  /** Routes POST /diagrams/parse on top of the plain project GET. */
  function withParseRoute(elements: unknown[]) {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'POST' && url.endsWith('/diagrams/parse')) {
        return Promise.resolve(jsonResponse(200, { elements }))
      }
      return Promise.resolve(jsonResponse(200, PROJECT))
    })
  }

  it('opens the split-pane code view over the still-mounted canvas', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, PROJECT)))
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })
    expect(screen.queryByTestId('code-panel')).not.toBeInTheDocument()

    await userEvent.click(screen.getByTestId('open-code'))

    expect(await screen.findByTestId('code-panel')).toBeInTheDocument()
    expect(screen.getByRole('textbox')).toBeInTheDocument() // the source editor
    expect(screen.getByTestId('dsl-preview')).toBeInTheDocument()
    // The canvas stays mounted underneath so closing cannot lose edits.
    expect(screen.getByTestId('canvas')).toBeInTheDocument()

    await userEvent.click(screen.getByTestId('close-code'))
    expect(screen.queryByTestId('code-panel')).not.toBeInTheDocument()
    expect(screen.getByTestId('canvas')).toBeInTheDocument()
  })

  it('renders the parse result into the preview while typing', async () => {
    withParseRoute([PREVIEW_NODE])
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    const user = userEvent.setup()
    await user.click(screen.getByTestId('open-code'))
    await user.click(screen.getByRole('textbox'))
    await user.keyboard('node a API Gateway')

    const preview = await screen.findByTestId('dsl-preview')
    await waitFor(() => expect(preview).toHaveAttribute('data-element-count', '1'), {
      timeout: 4000,
    })
    expect(preview).toHaveTextContent('API Gateway')

    const parseCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        (init as RequestInit)?.method === 'POST' && (url as string).endsWith('/diagrams/parse'),
    )
    expect(parseCall).toBeDefined()
    const [, init] = parseCall as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({ source: 'node a API Gateway' })
  })

  it('restores the draft when the code view is reopened', async () => {
    withParseRoute([])
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    const user = userEvent.setup()
    await user.click(screen.getByTestId('open-code'))
    await user.click(screen.getByRole('textbox'))
    await user.keyboard('node saved Saved')
    await waitFor(() =>
      expect(localStorage.getItem('arcflow.dsl.p1')).toContain('node saved Saved'),
    )

    await user.click(screen.getByTestId('close-code'))
    await user.click(screen.getByTestId('open-code'))

    expect(screen.getByRole('textbox')).toHaveTextContent('node saved Saved')
  })

  it('generates the parsed diagram onto the canvas and autosaves it', async () => {
    withParseRoute([PREVIEW_NODE])
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    const user = userEvent.setup()
    await user.click(screen.getByTestId('open-code'))
    await user.click(screen.getByRole('textbox'))
    await user.keyboard('node a API Gateway')

    const preview = await screen.findByTestId('dsl-preview')
    await waitFor(() => expect(preview).toHaveAttribute('data-element-count', '1'), {
      timeout: 4000,
    })

    await user.click(screen.getByTestId('generate-to-canvas'))

    // The code view closes and the canvas remounts with the new scene.
    expect(screen.queryByTestId('code-panel')).not.toBeInTheDocument()
    await waitFor(() => expect(canvas.scene).toEqual({ elements: [PREVIEW_NODE] }))
    // The generated scene also lands in the shared collaboration document.
    expect(collab.write).toHaveBeenCalledWith([PREVIEW_NODE])

    await waitFor(
      () => expect(screen.getByTestId('save-state')).toHaveTextContent('All changes saved'),
      { timeout: 4000 },
    )
    const patches = patchCalls(fetchMock)
    expect(patches).toHaveLength(1)
    const [, init] = patches[0] as [string, RequestInit]
    expect(JSON.parse(init.body as string).scene).toEqual({ elements: [PREVIEW_NODE] })
  })

  it('does not let a stale remote scene survive the canvas remount', async () => {
    // Regression guard: the remounted canvas starts with its sync guard
    // cleared, so a remote scene received before a programmatic scene
    // replacement must be dropped rather than applied over the new one.
    withParseRoute([PREVIEW_NODE])
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    const remote = [{ id: 'remote-1', type: 'rectangle' }]
    act(() => collab.onScene?.(remote))
    expect(canvas.syncedElements).toEqual(remote)

    const user = userEvent.setup()
    await user.click(screen.getByTestId('open-code'))
    await user.click(screen.getByRole('textbox'))
    await user.keyboard('node a API Gateway')

    const preview = await screen.findByTestId('dsl-preview')
    await waitFor(() => expect(preview).toHaveAttribute('data-element-count', '1'), {
      timeout: 4000,
    })
    await user.click(screen.getByTestId('generate-to-canvas'))

    await waitFor(() => expect(canvas.scene).toEqual({ elements: [PREVIEW_NODE] }))
    expect(canvas.syncedElements).toBeNull()
  })

  /** Routes POST /diagrams/generate on top of the plain project GET. */
  function withGenerateRoute(body: unknown, status = 200) {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'POST' && url.endsWith('/diagrams/generate')) {
        return Promise.resolve(jsonResponse(status, body))
      }
      return Promise.resolve(jsonResponse(200, PROJECT))
    })
  }

  it('creates a diagram from an AI prompt and autosaves it', async () => {
    withGenerateRoute({ source: 'node a API Gateway', elements: [PREVIEW_NODE] })
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    const user = userEvent.setup()
    await user.click(screen.getByTestId('open-ai'))
    expect(await screen.findByTestId('ai-panel')).toBeInTheDocument()

    await user.type(screen.getByTestId('ai-prompt'), 'an api gateway')
    await user.click(screen.getByTestId('generate-ai'))

    // The canvas remounts with the generated scene and the panel closes.
    await waitFor(() => expect(canvas.scene).toEqual({ elements: [PREVIEW_NODE] }))
    expect(screen.queryByTestId('ai-panel')).not.toBeInTheDocument()
    // The generated source becomes the Code view's draft.
    expect(localStorage.getItem('arcflow.dsl.p1')).toBe('node a API Gateway')
    await waitFor(
      () => expect(screen.getByTestId('save-state')).toHaveTextContent('All changes saved'),
      { timeout: 4000 },
    )
    const patches = patchCalls(fetchMock)
    expect(patches).toHaveLength(1)
    const [, patchInit] = patches[0] as [string, RequestInit]
    expect(JSON.parse(patchInit.body as string).scene).toEqual({ elements: [PREVIEW_NODE] })

    const generate = fetchMock.mock.calls.find(
      ([url, init]) =>
        (init as RequestInit)?.method === 'POST' && (url as string).endsWith('/diagrams/generate'),
    )
    expect(generate).toBeDefined()
    const [, generateInit] = generate as [string, RequestInit]
    expect(JSON.parse(generateInit.body as string)).toEqual({ prompt: 'an api gateway' })
  })

  it('keeps the canvas untouched when generation fails', async () => {
    withGenerateRoute({ detail: 'AI generation is not configured', errors: [] }, 503)
    renderEditor()
    await screen.findByRole('heading', { name: 'My diagram' })

    const user = userEvent.setup()
    await user.click(screen.getByTestId('open-ai'))
    await user.type(await screen.findByTestId('ai-prompt'), 'an api gateway')
    await user.click(screen.getByTestId('generate-ai'))

    expect(await screen.findByRole('alert')).toHaveTextContent('AI generation is not configured')
    expect(screen.getByTestId('ai-panel')).toBeInTheDocument()
    expect(canvas.scene).toEqual(PROJECT.scene) // untouched
    expect(patchCalls(fetchMock)).toHaveLength(0)
  })
})
