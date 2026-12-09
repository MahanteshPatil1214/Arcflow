/**
 * The split-pane code view (Phase 5.5): typing updates the diagram
 * through the debounced parse, invalid source keeps the last valid
 * rendering on screen with its diagnostics (spec §10), and the draft is
 * kept per project.
 */

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Element } from '../engine/types'
import { parseDiagram, type ParseOutcome } from './api'
import CodePanel from './CodePanel'

vi.mock('./api', () => ({ parseDiagram: vi.fn() }))

const parseDiagramMock = vi.mocked(parseDiagram)

const NODE = {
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
} satisfies Element

const DIAGNOSTIC = { line: 2, code: 'E_UNKNOWN', message: 'unknown node `gone`' }

/** Parse by content: valid sources render the node, broken ones diagnose. */
function mockByContent() {
  parseDiagramMock.mockImplementation(async (source): Promise<ParseOutcome> =>
    source.includes('gone') ? { ok: false, errors: [DIAGNOSTIC] } : { ok: true, elements: [NODE] },
  )
}

async function typeSource(text: string) {
  const user = userEvent.setup()
  await user.click(screen.getByRole('textbox'))
  await user.keyboard(text)
}

describe('CodePanel', () => {
  beforeEach(() => {
    localStorage.clear()
    parseDiagramMock.mockReset()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('starts empty with a starter hint instead of a blank pane', () => {
    render(<CodePanel projectId="p1" onClose={vi.fn()} onGenerate={vi.fn()} />)

    expect(screen.getByTestId('code-status')).toHaveTextContent('Type to preview')
    expect(screen.getByTestId('dsl-preview')).toHaveTextContent('Nothing to preview yet')
    expect(parseDiagramMock).not.toHaveBeenCalled()
  })

  it('updates the diagram as you type', async () => {
    mockByContent()
    render(<CodePanel projectId="p1" onClose={vi.fn()} onGenerate={vi.fn()} />)

    await typeSource('node a API Gateway')

    await waitFor(() => expect(parseDiagramMock).toHaveBeenCalledWith('node a API Gateway'))
    expect(await screen.findByText('1 element')).toBeInTheDocument()

    const preview = await screen.findByTestId('dsl-preview')
    await waitFor(() => expect(preview).toHaveAttribute('data-element-count', '1'))
    expect(preview.querySelector('rect')).not.toBeNull() // the node, as SVG
    expect(preview).toHaveTextContent('API Gateway')
  })

  it('lists diagnostics and keeps the last valid diagram on screen', async () => {
    mockByContent()
    render(<CodePanel projectId="p1" onClose={vi.fn()} onGenerate={vi.fn()} />)

    await typeSource('node a API Gateway')
    const preview = await screen.findByTestId('dsl-preview')
    await waitFor(() => expect(preview).toHaveAttribute('data-element-count', '1'))

    // Break the source: the endpoint now answers with a diagnostic.
    await typeSource('\nedge a -> gone')

    const diagnostics = await screen.findByTestId('code-diagnostics')
    expect(diagnostics).toHaveTextContent('Line 2')
    expect(diagnostics).toHaveTextContent('E_UNKNOWN')
    expect(diagnostics).toHaveTextContent('unknown node `gone`')
    expect(screen.getByTestId('code-status')).toHaveTextContent('1 error')
    expect(preview).toHaveAttribute('data-element-count', '1') // spec §10: keep it
    expect(document.querySelector('.cm-dsl-error')).not.toBeNull() // marked inline
  })

  it('keeps the draft per project across a reopen', async () => {
    mockByContent()
    const first = render(<CodePanel projectId="p1" onClose={vi.fn()} onGenerate={vi.fn()} />)

    await typeSource('node saved Saved')
    await waitFor(() =>
      expect(localStorage.getItem('arcflow.dsl.p1')).toContain('node saved Saved'),
    )
    first.unmount()

    render(<CodePanel projectId="p1" onClose={vi.fn()} onGenerate={vi.fn()} />)
    expect(screen.getByRole('textbox')).toHaveTextContent('node saved Saved')
    // A restored draft is parsed without waiting for a keystroke.
    await waitFor(() => expect(parseDiagramMock).toHaveBeenCalledWith('node saved Saved'))
  })

  it('returns to the canvas through the close button', async () => {
    const onClose = vi.fn()
    render(<CodePanel projectId="p1" onClose={onClose} onGenerate={vi.fn()} />)

    await userEvent.setup().click(screen.getByTestId('close-code'))

    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('offers the one-way generate button once a diagram has parsed', async () => {
    mockByContent()
    const onGenerate = vi.fn()
    render(<CodePanel projectId="p1" onClose={vi.fn()} onGenerate={onGenerate} />)

    expect(screen.getByTestId('generate-to-canvas')).toBeDisabled() // nothing parsed yet

    await typeSource('node a API Gateway')
    expect(await screen.findByText('1 element')).toBeInTheDocument()

    await userEvent.setup().click(screen.getByTestId('generate-to-canvas'))

    expect(onGenerate).toHaveBeenCalledWith([NODE])
  })
})
