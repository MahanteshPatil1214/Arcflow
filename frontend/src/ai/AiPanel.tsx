/**
 * AI prompt box (Phase 6.3): describe a diagram, get one on the canvas.
 *
 * `POST /diagrams/generate` validates the model's DSL server-side (parser
 * + layout, with retries), so this panel only ever shows three things:
 * the ready state, a loading state while the request is in flight, or
 * the failure message with the panel still open for another try. A reply
 * that lands after the panel closed is dropped — closing means cancel.
 */

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { errorMessage } from '../auth/errorMessage'
import { generateDiagram, type GeneratedDiagram } from './api'

export interface AiPanelProps {
  onClose: () => void
  /** A validated diagram: the editor replaces the canvas scene with it. */
  onGenerated: (diagram: GeneratedDiagram) => void
}

export default function AiPanel({ onClose, onGenerated }: AiPanelProps) {
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Closing the panel cancels the outcome: a late reply must not touch the canvas.
  const open = useRef(true)
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const ask = prompt.trim()
    if (!ask || busy) return
    setBusy(true)
    setError(null)
    try {
      const diagram = await generateDiagram(ask)
      if (open.current) onGenerated(diagram)
    } catch (thrown) {
      if (open.current) setError(errorMessage(thrown))
    } finally {
      if (open.current) setBusy(false)
    }
  }

  return (
    <section className="ai-panel" data-testid="ai-panel" aria-label="AI diagram">
      <header className="ai-panel-header">
        <h2>AI diagram</h2>
        <button
          type="button"
          className="header-action"
          data-testid="close-ai"
          aria-label="Close AI panel"
          onClick={onClose}
        >
          ×
        </button>
      </header>

      <form onSubmit={(event) => void handleSubmit(event)}>
        <label className="ai-label" htmlFor="ai-prompt">
          Describe the diagram you want
        </label>
        <textarea
          id="ai-prompt"
          className="ai-prompt"
          data-testid="ai-prompt"
          placeholder="e.g. a client calls the api, which reads from postgres"
          value={prompt}
          disabled={busy}
          onChange={(event) => setPrompt(event.target.value)}
        />

        {error !== null && (
          <p className="ai-error" role="alert">
            {error}
          </p>
        )}

        <div className="ai-actions">
          <span className="ai-status" role="status" data-testid="ai-status">
            {busy ? 'Generating…' : error === null ? 'Ready' : 'Generation failed'}
          </span>
          <button
            type="submit"
            className="header-action generate-action"
            data-testid="generate-ai"
            disabled={busy || prompt.trim() === ''}
            title={
              prompt.trim() === ''
                ? 'Describe the diagram first'
                : 'Ask the AI for a diagram and put it on the canvas'
            }
          >
            {busy ? 'Generating…' : 'Generate diagram'}
          </button>
        </div>
      </form>

      <p className="ai-hint">
        The result replaces the canvas scene and is autosaved; open <strong>Code</strong> to edit
        the source it produced.
      </p>
    </section>
  )
}
