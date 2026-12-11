/**
 * Client for `POST /diagrams/generate` (Phase 6): a prompt in, validated
 * DSL source plus its laid-out elements back.
 *
 * Failures arrive as an `ApiError` carrying the backend's `detail` — not
 * configured, provider failure, or output that never parsed — which the
 * prompt panel shows verbatim.
 */

import { apiRequest } from '../api/client'
import type { Element } from '../engine/types'

/** What a successful generation returns: editable source and its picture. */
export interface GeneratedDiagram {
  source: string
  elements: Element[]
}

export function generateDiagram(prompt: string): Promise<GeneratedDiagram> {
  return apiRequest<GeneratedDiagram>('/diagrams/generate', {
    method: 'POST',
    body: { prompt },
  })
}
