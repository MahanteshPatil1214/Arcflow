/**
 * The CodeMirror wrapper: controlled value in, edits out, error lines
 * marked from parser diagnostics (spec §10).
 */

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CodeEditor from './CodeEditor'

describe('CodeEditor', () => {
  it('renders the source as editable text', async () => {
    const onChange = vi.fn()
    render(<CodeEditor value="node a A" onChange={onChange} />)

    const editor = screen.getByRole('textbox')
    expect(editor).toHaveTextContent('node a A')

    const user = userEvent.setup()
    await user.click(editor)
    await user.keyboard('!')
    // jsdom reports no text metrics, so the caret stays at the document
    // start — what matters is that the edit reached the caller verbatim.
    expect(onChange).toHaveBeenLastCalledWith('!node a A')
  })

  it('reports what was typed so the caller stays in control', async () => {
    const onChange = vi.fn()
    render(<CodeEditor value="" onChange={onChange} ariaLabel="Diagram source" />)

    const user = userEvent.setup()
    await user.click(screen.getByRole('textbox'))
    await user.keyboard('edge a -> b')

    expect(onChange).toHaveBeenLastCalledWith('edge a -> b')
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-label', 'Diagram source')
  })

  it('replaces the document when the value changes from outside', () => {
    const { rerender } = render(<CodeEditor value="node a A" onChange={vi.fn()} />)

    rerender(<CodeEditor value={'node a A\nnode b B'} onChange={vi.fn()} />)
    expect(screen.getByRole('textbox')).toHaveTextContent('node b B')

    rerender(<CodeEditor value="" onChange={vi.fn()} />)
    expect(screen.getByRole('textbox').textContent).toBe('')
  })

  it('marks the lines the parser reported and clears them again', () => {
    const diagnostics = [{ line: 2, code: 'E_UNKNOWN', message: 'unknown node `gone`' }]
    const { rerender } = render(
      <CodeEditor
        value={'node a A\nedge a -> gone'}
        onChange={vi.fn()}
        diagnostics={diagnostics}
      />,
    )

    const marked = document.querySelector('.cm-dsl-error')
    expect(marked).not.toBeNull()
    expect(marked).toHaveAttribute('title', 'E_UNKNOWN: unknown node `gone`')
    expect(marked).toHaveTextContent('edge a -> gone')

    rerender(<CodeEditor value={'node a A\nedge a -> gone'} onChange={vi.fn()} />)
    expect(document.querySelector('.cm-dsl-error')).toBeNull()
  })

  it('clamps a diagnostic that points past the end of the document', () => {
    render(
      <CodeEditor
        value="node a A"
        onChange={vi.fn()}
        diagnostics={[{ line: 99, code: 'E_SYNTAX', message: 'nope' }]}
      />,
    )

    const marked = document.querySelector('.cm-dsl-error')
    expect(marked).not.toBeNull()
    expect(marked).toHaveTextContent('node a A')
  })
})
