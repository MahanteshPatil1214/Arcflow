import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import StylePanel from './StylePanel'
import type { Element, RectangleElement } from '../engine/types'
import { createDefaultStyle } from '../engine/types'

function rect(overrides: Partial<RectangleElement> = {}): RectangleElement {
  return {
    id: 'a',
    type: 'rectangle',
    x: 0,
    y: 0,
    w: 10,
    h: 10,
    rotation: 0,
    style: createDefaultStyle(),
    ...overrides,
  }
}

function textElement(): Element {
  return { ...rect(), id: 't', type: 'text', text: 'Hi' }
}

describe('StylePanel', () => {
  it('renders nothing without a selection', () => {
    render(<StylePanel elements={[]} onPatch={vi.fn()} /> )
    expect(screen.queryByRole('group', { name: 'Style' })).toBeNull()
  })

  it('shows the first selected element’s style', () => {
    render(
      <StylePanel
        elements={[
          rect({ style: { ...createDefaultStyle(), stroke: '#ff0000', strokeWidth: 4, opacity: 0.5 } }),
          rect({ id: 'b' }),
        ]}
        onPatch={vi.fn()}
      />,
    )

    expect(screen.getByLabelText('Stroke')).toHaveValue('#ff0000')
    expect(screen.getByLabelText('Stroke width')).toHaveValue(4)
    expect(screen.getByLabelText('Opacity')).toHaveValue('50')
  })

  it('emits patches for stroke, fill, width and opacity', () => {
    const onPatch = vi.fn()
    render(<StylePanel elements={[rect()]} onPatch={onPatch} />)

    fireEvent.change(screen.getByLabelText('Stroke'), { target: { value: '#00ff00' } })
    fireEvent.change(screen.getByLabelText('Stroke width'), { target: { value: '6' } })
    fireEvent.change(screen.getByLabelText('Opacity'), { target: { value: '35' } })

    expect(onPatch).toHaveBeenCalledWith({ stroke: '#00ff00' })
    expect(onPatch).toHaveBeenCalledWith({ strokeWidth: 6 })
    expect(onPatch).toHaveBeenCalledWith({ opacity: 0.35 })
  })

  it('toggles the fill off and back on', () => {
    const onPatch = vi.fn()
    const { rerender } = render(<StylePanel elements={[rect()]} onPatch={onPatch} />)

    // Default style has fill: 'none' → the checkbox starts checked.
    expect(screen.getByLabelText('No fill')).toBeChecked()

    fireEvent.click(screen.getByLabelText('No fill'))
    expect(onPatch).toHaveBeenLastCalledWith({ fill: '#ffffff' })

    // Simulate Canvas applying the patch: fill becomes visible again.
    rerender(
      <StylePanel
        elements={[rect({ style: { ...createDefaultStyle(), fill: '#ffffff' } })]}
        onPatch={onPatch}
      />,
    )
    expect(screen.getByLabelText('No fill')).not.toBeChecked()
    expect(screen.getByLabelText('Fill')).toBeEnabled()

    fireEvent.click(screen.getByLabelText('No fill'))
    expect(onPatch).toHaveBeenLastCalledWith({ fill: 'none' })
  })

  it('hides font controls when nothing displays text', () => {
    render(<StylePanel elements={[rect()]} onPatch={vi.fn()} />)

    expect(screen.queryByLabelText('Font family')).toBeNull()
    expect(screen.queryByLabelText('Font size')).toBeNull()
  })

  it('shows font controls for text elements and patches them', () => {
    const onPatch = vi.fn()
    render(<StylePanel elements={[rect(), textElement()]} onPatch={onPatch} />)

    fireEvent.change(screen.getByLabelText('Font size'), { target: { value: '32' } })
    expect(onPatch).toHaveBeenCalledWith({ fontSize: 32 })

    fireEvent.change(screen.getByLabelText('Font family'), {
      target: { value: 'Georgia, serif' },
    })
    expect(onPatch).toHaveBeenCalledWith({ fontFamily: 'Georgia, serif' })
  })

  it('ignores invalid numeric input', () => {
    const onPatch = vi.fn()
    render(<StylePanel elements={[rect()]} onPatch={onPatch} />)

    fireEvent.change(screen.getByLabelText('Stroke width'), { target: { value: 'abc' } })
    expect(onPatch).not.toHaveBeenCalled()
  })
})
