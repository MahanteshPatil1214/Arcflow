/**
 * Client for `POST /diagrams/parse` (docs/DIAGRAM_SPEC.md §9).
 *
 * The endpoint answers 200 with positioned elements or 422 with a
 * line-accurate `errors` array; both are folded into one outcome type so
 * callers can branch without catching.
 */

import { ApiError, apiRequest } from '../api/client'
import type { Element } from '../engine/types'

/** One diagnostic: a source line, a stable code, a message (spec §10). */
export interface DslDiagnostic {
  line: number
  code: string
  message: string
  column?: number | null
}

export type ParseOutcome =
  { ok: true; elements: Element[] } | { ok: false; errors: DslDiagnostic[] }

/** Parse DSL source into canvas-ready elements, or report its diagnostics. */
export async function parseDiagram(source: string): Promise<ParseOutcome> {
  try {
    const result = await apiRequest<{ elements: Element[] }>('/diagrams/parse', {
      method: 'POST',
      body: { source },
    })
    return { ok: true, elements: result.elements }
  } catch (error) {
    if (error instanceof ApiError && error.status === 422) {
      const errors = (error.body as { errors?: unknown } | undefined)?.errors
      if (Array.isArray(errors)) return { ok: false, errors: errors as DslDiagnostic[] }
    }
    throw error // network failure, auth, or a body we do not recognise
  }
}
