/**
 * Read-only preview of the last diagram that parsed (Phase 5.5).
 *
 * The backend's positioned elements are rendered with the same SVG
 * exporter the file menu uses, so the preview matches what an export
 * would contain; the `viewBox` scales it to the pane. An empty diagram
 * shows a starter snippet instead of a blank rectangle.
 */

import { useMemo } from 'react'
import type { Element } from '../engine/types'
import { exportSVG } from '../tools/export'

const STARTER = `node api API Gateway
node db  Database
api > db`

export interface DslPreviewProps {
  /** Elements from the most recent successful parse. */
  elements: readonly Element[]
}

export default function DslPreview({ elements }: DslPreviewProps) {
  const isEmpty = elements.length === 0
  // Recompute only for a new parse, not for every keystroke in the editor.
  const svg = useMemo(() => (isEmpty ? '' : exportSVG(elements)), [elements, isEmpty])

  if (isEmpty) {
    return (
      <div className="dsl-preview dsl-preview-empty" data-testid="dsl-preview">
        <p>Nothing to preview yet.</p>
        <pre>{STARTER}</pre>
      </div>
    )
  }

  return (
    <div
      className="dsl-preview"
      data-testid="dsl-preview"
      data-element-count={elements.length}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
