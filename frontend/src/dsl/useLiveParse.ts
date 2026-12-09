/**
 * Debounced live parsing for the code editor (Phase 5.5).
 *
 * Every source change schedules a parse after a short quiet period; only
 * the most recent edit may update the state, so a slow response can never
 * overwrite a newer one. While the source is invalid the last valid
 * diagram stays on screen (spec §10).
 */

import { useEffect, useRef, useState } from 'react'
import { errorMessage } from '../auth/errorMessage'
import type { Element } from '../engine/types'
import { parseDiagram, type DslDiagnostic } from './api'

/** Quiet time before a keystroke burst is sent to the parse endpoint. */
export const PARSE_DEBOUNCE_MS = 300

export type LiveParseStatus = 'idle' | 'parsing' | 'valid' | 'invalid' | 'failed'

export interface LiveParse {
  status: LiveParseStatus
  /** The last diagram that parsed — kept while the source is invalid. */
  elements: Element[]
  /** Diagnostics from the most recent invalid source, else `null`. */
  errors: DslDiagnostic[] | null
  /** Why the request itself failed (network, server error), else `null`. */
  failure: string | null
}

const IDLE: LiveParse = { status: 'idle', elements: [], errors: null, failure: null }

export function useLiveParse(source: string): LiveParse {
  const [state, setState] = useState<LiveParse>(IDLE)
  const sequence = useRef(0)
  const initial = useRef(true)

  useEffect(() => {
    const isInitial = initial.current
    initial.current = false
    // An editor that opens empty has nothing worth requesting yet.
    if (isInitial && source === '') return

    const seq = ++sequence.current
    const timer = setTimeout(() => {
      setState((previous) => ({ ...previous, status: 'parsing' }))
      parseDiagram(source).then(
        (outcome) => {
          if (seq !== sequence.current) return // a newer edit is in charge
          if (outcome.ok) {
            setState({ status: 'valid', elements: outcome.elements, errors: null, failure: null })
          } else {
            setState((previous) => ({ ...previous, status: 'invalid', errors: outcome.errors }))
          }
        },
        (thrown: unknown) => {
          if (seq !== sequence.current) return
          setState((previous) => ({
            ...previous,
            status: 'failed',
            errors: null,
            failure: errorMessage(thrown),
          }))
        },
      )
    }, PARSE_DEBOUNCE_MS)

    return () => clearTimeout(timer)
  }, [source])

  return state
}
