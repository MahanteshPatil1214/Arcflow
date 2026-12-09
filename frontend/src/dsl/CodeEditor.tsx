/**
 * The diagram source editor: a CodeMirror 6 view kept in step with a
 * controlled `value`.
 *
 * The view is created once and edits flow out through `onChange`; when the
 * source is replaced from outside (restored draft, cleared document) the
 * effect below writes it back into the view. Error lines from the parser
 * are marked with the `cm-dsl-error` class (spec §10).
 */

import { useEffect, useLayoutEffect, useRef } from 'react'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { syntaxHighlighting } from '@codemirror/language'
import { EditorState, StateEffect, StateField, type Extension } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  highlightActiveLine,
  keymap,
  lineNumbers,
  type DecorationSet,
} from '@codemirror/view'
import type { DslDiagnostic } from './api'
import { dslHighlightStyle, dslLanguage } from './language'

const NO_DIAGNOSTICS: readonly DslDiagnostic[] = []

/** Mark every line a diagnostic points at (clamped to the document). */
function errorDecorations(
  state: EditorState,
  diagnostics: readonly DslDiagnostic[],
): DecorationSet {
  if (diagnostics.length === 0) return Decoration.none
  const ranges = diagnostics.map((diagnostic) => {
    const line = state.doc.line(Math.min(Math.max(diagnostic.line, 1), state.doc.lines))
    return Decoration.line({
      attributes: {
        class: 'cm-dsl-error',
        title: `${diagnostic.code}: ${diagnostic.message}`,
      },
    }).range(line.from)
  })
  return Decoration.set(ranges, true)
}

const setDiagnosticsEffect = StateEffect.define<readonly DslDiagnostic[]>()

const diagnosticsField = StateField.define<DecorationSet>({
  create: (state) => errorDecorations(state, []),
  update(decorations, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setDiagnosticsEffect)) return errorDecorations(transaction.state, effect.value)
    }
    if (transaction.docChanged && decorations !== Decoration.none) {
      return decorations.map(transaction.changes)
    }
    return decorations
  },
})

/** Light theme matching the rest of the editor chrome. */
const editorTheme = EditorView.theme(
  {
    '&': { height: '100%', color: '#0f172a', backgroundColor: '#ffffff' },
    '.cm-scroller': {
      fontFamily: "ui-monospace, 'Cascadia Code', Menlo, Consolas, monospace",
      fontSize: '13px',
      lineHeight: '1.55',
    },
    '.cm-content': { padding: '8px 0', caretColor: '#2563eb' },
    '.cm-gutters': {
      backgroundColor: '#f8fafc',
      color: '#94a3b8',
      border: 'none',
      borderRight: '1px solid #e2e8f0',
    },
    '.cm-lineNumbers .cm-gutterElement': { padding: '0 8px 0 12px', minWidth: '40px' },
    '.cm-activeLine': { backgroundColor: '#f8fafc66' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: '#2563eb' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
      backgroundColor: '#dbeafe',
    },
  },
  { dark: false },
)

export interface CodeEditorProps {
  /** The document to show; replaced wholesale when it differs from the view. */
  value: string
  onChange: (value: string) => void
  /** Parser diagnostics whose lines are marked in the gutter area. */
  diagnostics?: readonly DslDiagnostic[]
  ariaLabel?: string
}

export default function CodeEditor({
  value,
  onChange,
  diagnostics = NO_DIAGNOSTICS,
  ariaLabel = 'Diagram code',
}: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  // The view is built once, so mount-time props are read through refs.
  const initial = useRef({ value, ariaLabel })
  const changeRef = useRef(onChange)
  // Set while an external `value` is written into the view: that change
  // came from the caller, so it must not echo back through onChange.
  const applyingRef = useRef(false)

  useEffect(() => {
    changeRef.current = onChange
  })

  // The view is created in a layout effect so it exists before the value
  // and diagnostics sync effects below run on mount.
  useLayoutEffect(() => {
    const host = hostRef.current
    if (!host) return
    const extensions: Extension[] = [
      lineNumbers(),
      highlightActiveLine(),
      history(),
      keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
      dslLanguage,
      syntaxHighlighting(dslHighlightStyle),
      EditorState.tabSize.of(2),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ 'aria-label': initial.current.ariaLabel }),
      editorTheme,
      diagnosticsField,
      EditorView.decorations.from(diagnosticsField),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !applyingRef.current) {
          changeRef.current(update.state.doc.toString())
        }
      }),
    ]
    const view = new EditorView({
      parent: host,
      state: EditorState.create({ doc: initial.current.value, extensions }),
    })
    viewRef.current = view
    return () => {
      view.destroy()
      viewRef.current = null
    }
  }, [])

  // Layout effects, not passive ones: they run with the commit, before the
  // next keystroke can move the document past the prop being applied.
  useLayoutEffect(() => {
    const view = viewRef.current
    if (!view) return
    const current = view.state.doc.toString()
    if (current !== value) {
      applyingRef.current = true
      try {
        view.dispatch({ changes: { from: 0, to: current.length, insert: value } })
      } finally {
        applyingRef.current = false
      }
    }
  }, [value])

  useLayoutEffect(() => {
    viewRef.current?.dispatch({ effects: setDiagnosticsEffect.of(diagnostics) })
  }, [diagnostics])

  return <div className="code-editor" ref={hostRef} data-testid="code-editor" />
}
