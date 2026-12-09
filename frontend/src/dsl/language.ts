/**
 * CodeMirror support for the diagram DSL (docs/DIAGRAM_SPEC.md).
 *
 * A small stream tokenizer mirroring the backend Lark grammar: statement
 * keywords, `//` comments, quoted strings, colors, numbers and the arrow
 * operators. Highlighting is cosmetic — the backend stays the source of
 * truth for what is valid.
 */

import { HighlightStyle, StreamLanguage, type StreamParser } from '@codemirror/language'
import { tags } from '@lezer/highlight'

const KEYWORDS = new Set(['node', 'edge', 'group', 'in', 'style'])

const dslStreamParser: StreamParser<Record<string, never>> = {
  startState: () => ({}),
  token(stream) {
    if (stream.eatSpace()) return null
    if (stream.match('//')) {
      stream.skipToEnd()
      return 'comment'
    }
    if (stream.match(/^"(?:[^"\\]|\\.)*"/)) return 'string'
    if (stream.match(/^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}(?:[0-9a-fA-F]{2})?)?/)) return 'number'
    if (stream.match(/^-?\d+(?:\.\d+)?/)) return 'number'
    if (stream.match(/^->|^-|^[<>]/)) return 'operator'
    if (stream.match(/^[A-Za-z_][A-Za-z0-9_/-]*/)) {
      return KEYWORDS.has(stream.current()) ? 'keyword' : 'variableName'
    }
    stream.next() // unknown character: skip it so the stream always advances
    return null
  },
}

/** The DSL as a CodeMirror language. */
export const dslLanguage = StreamLanguage.define(dslStreamParser)

/** Colours for the tokens above, in the app's palette. */
export const dslHighlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: '#7c3aed', fontWeight: '600' },
  { tag: tags.comment, color: '#94a3b8', fontStyle: 'italic' },
  { tag: tags.string, color: '#0f766e' },
  { tag: tags.number, color: '#b45309' },
  { tag: tags.operator, color: '#2563eb' },
  { tag: tags.variableName, color: '#0f172a' },
])
