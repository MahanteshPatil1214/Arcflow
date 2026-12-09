/**
 * Split-pane code view (Phase 5.5): the DSL source on the left, a live
 * preview on the right.
 *
 * Edits are parsed after a short quiet period (see `useLiveParse`). While
 * the source is invalid the offending lines are marked, the diagnostics
 * are listed under the editor, and the last valid diagram stays on
 * screen (spec §10). The draft is stored per project so a reload brings
 * the text back.
 */

import { useEffect, useState } from 'react'
import type { Element } from '../engine/types'
import type { DslDiagnostic } from './api'
import CodeEditor from './CodeEditor'
import DslPreview from './DslPreview'
import { useLiveParse, type LiveParse } from './useLiveParse'

const NO_DIAGNOSTICS: readonly DslDiagnostic[] = []

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

/** One-line summary of the parse state for the panel header. */
function statusText(parse: LiveParse): string {
  switch (parse.status) {
    case 'idle':
      return 'Type to preview'
    case 'parsing':
      return 'Parsing…'
    case 'valid':
      return plural(parse.elements.length, 'element')
    case 'invalid':
      return plural(parse.errors?.length ?? 0, 'error')
    case 'failed':
      return parse.failure ?? 'Could not reach the server'
  }
}

export interface CodePanelProps {
  projectId: string
  onClose: () => void
  /** One-way sync (Phase 5.6): hand the last valid diagram to the canvas. */
  onGenerate: (elements: Element[]) => void
}

export default function CodePanel({ projectId, onClose, onGenerate }: CodePanelProps) {
  const storageKey = `arcflow.dsl.${projectId}`
  const [source, setSource] = useState(() => localStorage.getItem(storageKey) ?? '')
  const parse = useLiveParse(source)
  const { errors } = parse

  useEffect(() => {
    localStorage.setItem(storageKey, source)
  }, [storageKey, source])

  return (
    <section className="code-panel" data-testid="code-panel" aria-label="Diagram code">
      <header className="code-panel-header">
        <button type="button" className="header-action" data-testid="close-code" onClick={onClose}>
          ← Canvas
        </button>
        <h2>Diagram code</h2>
        <span
          className={`code-status code-status-${parse.status}`}
          role="status"
          data-testid="code-status"
        >
          {statusText(parse)}
        </span>
        <button
          type="button"
          className="header-action generate-action"
          data-testid="generate-to-canvas"
          disabled={parse.elements.length === 0}
          title={
            parse.elements.length === 0
              ? 'Nothing to generate yet — the source must parse first'
              : 'Replace the canvas scene with the last valid diagram'
          }
          onClick={() => onGenerate(parse.elements)}
        >
          Generate to canvas
        </button>
      </header>

      <div className="code-pane code-source-pane">
        <CodeEditor
          value={source}
          onChange={setSource}
          diagnostics={errors ?? NO_DIAGNOSTICS}
          ariaLabel="Diagram source"
        />
        {errors && errors.length > 0 && (
          <ul className="code-diagnostics" data-testid="code-diagnostics">
            {errors.map((error, index) => (
              <li key={`${error.line}-${error.code}-${index}`}>
                <strong>Line {error.line}</strong> · {error.code} · {error.message}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="code-pane code-preview-pane">
        <DslPreview elements={parse.elements} />
      </div>
    </section>
  )
}
