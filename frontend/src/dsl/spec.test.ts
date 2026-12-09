/**
 * Guards `docs/DIAGRAM_SPEC.md` — the normative DSL spec (Phase 5.1).
 *
 * The parser (`parser.ts`) and layout engine (`layout.ts`) are written
 * against this document, so the sections they depend on must not disappear.
 */

import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const spec = readFileSync(path.resolve(process.cwd(), '../docs/DIAGRAM_SPEC.md'), 'utf8')

describe('diagram DSL specification', () => {
  it('exists and is non-trivial', () => {
    expect(spec.length).toBeGreaterThan(4000)
    expect(spec).toContain('# Arcflow Diagram DSL Specification')
  })

  it('covers nodes, edges, labels, groups and styles', () => {
    // Section headings
    expect(spec).toMatch(/^## 2\. Nodes$/m)
    expect(spec).toMatch(/^## 3\. Chain shorthand$/m)
    expect(spec).toMatch(/^## 4\. Edges$/m)
    expect(spec).toMatch(/^## 5\. Groups$/m)
    expect(spec).toMatch(/^## 6\. Styles$/m)

    // Core syntax
    expect(spec).toContain('node id [label]')
    expect(spec).toContain('a > b > c')
    expect(spec).toContain('edge from -> to')
    expect(spec).toContain('group id [label]')
    expect(spec).toContain('style name')
    expect(spec).toContain('label')
    expect(spec).toContain('`icon`')
  })

  it('documents diagnostics, the parse endpoint and layout guarantees', () => {
    expect(spec).toContain('E_SYNTAX')
    expect(spec).toContain('E_UNKNOWN')
    expect(spec).toContain('E_DUP_ID')
    expect(spec).toContain('POST /diagrams/parse')
    expect(spec).toContain('The parser produces a `DiagramAst`')
    expect(spec).toContain('equal inputs produce equal coordinates')
  })
})
