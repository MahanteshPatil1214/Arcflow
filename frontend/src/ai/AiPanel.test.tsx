import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import AiPanel from './AiPanel'
import { generateDiagram, type GeneratedDiagram } from './api'

vi.mock('./api', () => ({ generateDiagram: vi.fn() }))

const DIAGRAM: GeneratedDiagram = {
  source: 'client > api > db',
  elements: [
    {
      id: 'client',
      type: 'rectangle',
      x: 0,
      y: 0,
      w: 120,
      h: 48,
      rotation: 0,
      text: 'client',
      style: {
        stroke: '#0f172a',
        fill: '#ffffff',
        strokeWidth: 2,
        fontFamily: 'system-ui',
        fontSize: 16,
        textAlign: 'center',
        opacity: 1,
      },
    },
  ],
}

/** A promise the test resolves by hand, to control the in-flight window. */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('AiPanel', () => {
  const onGenerated = vi.fn()
  const onClose = vi.fn()

  beforeEach(() => {
    onGenerated.mockReset()
    onClose.mockReset()
    vi.mocked(generateDiagram).mockReset()
  })

  it('keeps generate disabled until the prompt has text', async () => {
    render(<AiPanel onClose={onClose} onGenerated={onGenerated} />)
    const user = userEvent.setup()

    expect(screen.getByTestId('generate-ai')).toBeDisabled()

    await user.type(screen.getByTestId('ai-prompt'), '   ')
    expect(screen.getByTestId('generate-ai')).toBeDisabled()

    await user.type(screen.getByTestId('ai-prompt'), 'a box')
    expect(screen.getByTestId('generate-ai')).toBeEnabled()
  })

  it('shows a loading state while the request is in flight, then delivers', async () => {
    const pending = deferred<GeneratedDiagram>()
    vi.mocked(generateDiagram).mockReturnValue(pending.promise)
    render(<AiPanel onClose={onClose} onGenerated={onGenerated} />)
    const user = userEvent.setup()

    await user.type(screen.getByTestId('ai-prompt'), 'client calls api')
    await user.click(screen.getByTestId('generate-ai'))

    expect(generateDiagram).toHaveBeenCalledWith('client calls api')
    expect(screen.getByTestId('generate-ai')).toBeDisabled()
    expect(screen.getByTestId('ai-status')).toHaveTextContent('Generating…')
    expect(screen.getByTestId('ai-prompt')).toBeDisabled()

    await act(async () => pending.resolve(DIAGRAM))

    await waitFor(() => expect(onGenerated).toHaveBeenCalledWith(DIAGRAM))
    expect(screen.getByTestId('generate-ai')).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('surfaces the failure message and stays open for another try', async () => {
    vi.mocked(generateDiagram).mockRejectedValue(
      new ApiError(503, 'AI generation is not configured'),
    )
    render(<AiPanel onClose={onClose} onGenerated={onGenerated} />)
    const user = userEvent.setup()

    await user.type(screen.getByTestId('ai-prompt'), 'client calls api')
    await user.click(screen.getByTestId('generate-ai'))

    expect(await screen.findByRole('alert')).toHaveTextContent('AI generation is not configured')
    expect(onGenerated).not.toHaveBeenCalled()
    expect(screen.getByTestId('ai-panel')).toBeInTheDocument()
    expect(screen.getByTestId('ai-status')).toHaveTextContent('Generation failed')
    // The prompt survives the failure, so a retry is one click away.
    expect(screen.getByTestId('ai-prompt')).toHaveValue('client calls api')
    expect(screen.getByTestId('generate-ai')).toBeEnabled()
  })

  it('drops a reply that arrives after the panel is closed', async () => {
    const pending = deferred<GeneratedDiagram>()
    vi.mocked(generateDiagram).mockReturnValue(pending.promise)
    const { unmount } = render(<AiPanel onClose={onClose} onGenerated={onGenerated} />)
    const user = userEvent.setup()

    await user.type(screen.getByTestId('ai-prompt'), 'client calls api')
    await user.click(screen.getByTestId('generate-ai'))
    unmount()

    await act(async () => pending.resolve(DIAGRAM))

    expect(onGenerated).not.toHaveBeenCalled()
  })

  it('closes from the header button', async () => {
    render(<AiPanel onClose={onClose} onGenerated={onGenerated} />)
    const user = userEvent.setup()

    await user.click(screen.getByTestId('close-ai'))

    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
