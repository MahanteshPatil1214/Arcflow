import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Canvas from './Canvas'
import { createDefaultStyle, type Element, type RectangleElement } from './types'

function setup() {
  const onElementsChange = vi.fn()
  render(<Canvas scene={{ elements: [] }} onElementsChange={onElementsChange} />)
  return { canvas: screen.getByTestId('canvas'), onElementsChange }
}

function committedElements(onElementsChange: ReturnType<typeof vi.fn>): Element[] {
  return onElementsChange.mock.calls.at(-1)?.[0] ?? []
}

/** jsdom has no canvas implementation; the engine guards on a null context. */
function stubCanvas(): void {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    value: () => null,
    configurable: true,
  })
  Object.defineProperty(HTMLCanvasElement.prototype, 'setPointerCapture', {
    value: () => undefined,
    configurable: true,
  })
  Object.defineProperty(HTMLCanvasElement.prototype, 'releasePointerCapture', {
    value: () => undefined,
    configurable: true,
  })
  Object.defineProperty(HTMLCanvasElement.prototype, 'hasPointerCapture', {
    value: () => true,
    configurable: true,
  })
}

describe('Canvas drawing', () => {
  beforeEach(stubCanvas)

  it('draws an arrow with the arrow tool', () => {
    const { canvas, onElementsChange } = setup()

    fireEvent.keyDown(window, { code: 'KeyA' })
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 20, clientY: 30 })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 220, clientY: 130 })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1 })

    expect(onElementsChange).toHaveBeenCalledTimes(1)
    expect(committedElements(onElementsChange)).toHaveLength(1)
    expect(committedElements(onElementsChange)[0]).toMatchObject({
      type: 'arrow',
      from: { x: 20, y: 30 },
      to: { x: 220, y: 130 },
      x: 20,
      y: 30,
      w: 200,
      h: 100,
    })
  })

  it('draws a line with the line tool', () => {
    const { canvas, onElementsChange } = setup()

    fireEvent.keyDown(window, { code: 'KeyL' })
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 50, clientY: 0 })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1 })

    expect(committedElements(onElementsChange)[0]).toMatchObject({
      type: 'line',
      from: { x: 0, y: 0 },
      to: { x: 50, y: 0 },
      w: 50,
      h: 0,
    })
  })

  it('draws a freehand stroke with the freehand tool', () => {
    const { canvas, onElementsChange } = setup()

    fireEvent.keyDown(window, { code: 'KeyF' })
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 10, clientY: 10 })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 60, clientY: 40 })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 90, clientY: 20 })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1 })

    const element = committedElements(onElementsChange)[0]
    expect(element.type).toBe('freehand')
    expect(element.type === 'freehand' && element.points).toEqual([
      { x: 10, y: 10 },
      { x: 60, y: 40 },
      { x: 90, y: 20 },
    ])
    expect(element).toMatchObject({ x: 10, y: 10, w: 80, h: 30 })
  })

  it('discards a degenerate click', () => {
    const { canvas, onElementsChange } = setup()

    fireEvent.keyDown(window, { code: 'KeyL' })
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 50, clientY: 50 })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1 })

    expect(onElementsChange).not.toHaveBeenCalled()
  })

  it('draws nothing with the select tool', () => {
    const { canvas, onElementsChange } = setup()

    fireEvent.keyDown(window, { code: 'KeyA' })
    fireEvent.keyDown(window, { code: 'Escape' })
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1 })

    expect(onElementsChange).not.toHaveBeenCalled()
  })
})

describe('Canvas inline text editing', () => {
  beforeEach(stubCanvas)

  const rect: RectangleElement = {
    id: 'rect1',
    type: 'rectangle',
    x: 0,
    y: 0,
    w: 100,
    h: 50,
    rotation: 0,
    style: createDefaultStyle(),
  }

  function setupWith(elements: Element[]) {
    const onElementsChange = vi.fn()
    render(<Canvas scene={{ elements }} onElementsChange={onElementsChange} />)
    return { canvas: screen.getByTestId('canvas'), onElementsChange }
  }

  it('opens the editor over the shape on double click', () => {
    const { canvas } = setupWith([rect])

    // Camera starts at (0, 0, zoom 1), so screen === world.
    fireEvent.doubleClick(canvas, { clientX: 50, clientY: 25 })

    const editor = screen.getByTestId('inline-editor')
    expect(editor).toBeTruthy()
    expect((editor as HTMLTextAreaElement).value).toBe('')
  })

  it('commits a label edit on Enter', () => {
    const { canvas, onElementsChange } = setupWith([rect])

    fireEvent.doubleClick(canvas, { clientX: 50, clientY: 25 })
    fireEvent.change(screen.getByTestId('inline-editor'), { target: { value: 'Node' } })
    fireEvent.keyDown(screen.getByTestId('inline-editor'), { key: 'Enter' })

    expect(screen.queryByTestId('inline-editor')).toBeNull()
    expect(onElementsChange).toHaveBeenCalledTimes(1)
    expect(committedElements(onElementsChange)[0]).toMatchObject({
      id: 'rect1',
      type: 'rectangle',
      text: 'Node',
    })
  })

  it('commits a label edit when focus leaves the editor', () => {
    const { canvas, onElementsChange } = setupWith([rect])

    fireEvent.doubleClick(canvas, { clientX: 50, clientY: 25 })
    fireEvent.change(screen.getByTestId('inline-editor'), { target: { value: 'Blurred' } })
    fireEvent.blur(screen.getByTestId('inline-editor'))

    expect(screen.queryByTestId('inline-editor')).toBeNull()
    expect(committedElements(onElementsChange)[0]).toMatchObject({ text: 'Blurred' })
  })

  it('does not report an unchanged label', () => {
    const { canvas, onElementsChange } = setupWith([{ ...rect, text: 'Same' }])

    fireEvent.doubleClick(canvas, { clientX: 50, clientY: 25 })
    fireEvent.blur(screen.getByTestId('inline-editor'))

    expect(onElementsChange).not.toHaveBeenCalled()
  })

  it('creates a text element on double click of empty canvas', () => {
    const { canvas, onElementsChange } = setupWith([])

    fireEvent.doubleClick(canvas, { clientX: 30, clientY: 40 })
    fireEvent.change(screen.getByTestId('inline-editor'), { target: { value: 'Hello' } })
    fireEvent.keyDown(screen.getByTestId('inline-editor'), { key: 'Enter' })

    expect(committedElements(onElementsChange)).toHaveLength(1)
    expect(committedElements(onElementsChange)[0]).toMatchObject({
      type: 'text',
      text: 'Hello',
      x: 30,
      y: 40,
    })
  })

  it('discards an empty new text element on Escape', () => {
    const { canvas, onElementsChange } = setupWith([])

    fireEvent.doubleClick(canvas, { clientX: 30, clientY: 40 })
    fireEvent.change(screen.getByTestId('inline-editor'), { target: { value: 'Nope' } })
    fireEvent.keyDown(screen.getByTestId('inline-editor'), { key: 'Escape' })

    expect(screen.queryByTestId('inline-editor')).toBeNull()
    expect(onElementsChange).not.toHaveBeenCalled()
  })

  it('abandons an untyped new text element on blur', () => {
    const { canvas, onElementsChange } = setupWith([])

    fireEvent.doubleClick(canvas, { clientX: 30, clientY: 40 })
    fireEvent.blur(screen.getByTestId('inline-editor'))

    expect(onElementsChange).not.toHaveBeenCalled()
  })
})

describe('Canvas tool switching', () => {
  beforeEach(stubCanvas)

  function setup() {
    const onElementsChange = vi.fn()
    render(<Canvas scene={{ elements: [] }} onElementsChange={onElementsChange} />)
    return { canvas: screen.getByTestId('canvas'), onElementsChange }
  }

  function activeTool(): string | null {
    const pressed = document.querySelector('.toolbar-button[aria-pressed="true"]')
    return pressed?.textContent ?? null
  }

  it('renders the toolbar with select active by default', () => {
    setup()
    expect(screen.getByRole('toolbar', { name: 'Tools' })).toBeTruthy()
    expect(activeTool()).toBe('Select')
  })

  it('switches the active tool when a toolbar button is clicked', () => {
    setup()

    fireEvent.click(screen.getByRole('button', { name: 'Rect' }))
    expect(activeTool()).toBe('Rect')

    fireEvent.click(screen.getByRole('button', { name: 'Draw' }))
    expect(activeTool()).toBe('Draw')
  })

  it('switches the active tool via hotkeys', () => {
    setup()

    fireEvent.keyDown(window, { code: 'KeyO' })
    expect(activeTool()).toBe('Ellipse')

    fireEvent.keyDown(window, { code: 'KeyT' })
    expect(activeTool()).toBe('Text')

    fireEvent.keyDown(window, { code: 'Escape' })
    expect(activeTool()).toBe('Select')
  })

  it('draws a rectangle with the tool picked from the toolbar', () => {
    const { canvas, onElementsChange } = setup()

    fireEvent.click(screen.getByRole('button', { name: 'Rect' }))
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 40, clientY: 50 })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 140, clientY: 120 })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1 })

    expect(onElementsChange).toHaveBeenCalledTimes(1)
    expect(onElementsChange.mock.calls.at(-1)?.[0][0]).toMatchObject({
      type: 'rectangle',
      x: 40,
      y: 50,
      w: 100,
      h: 70,
    })
  })

  it('keeps drawing after Space is released', () => {
    const { canvas, onElementsChange } = setup()

    // Space-hold pans; releasing it returns to the previously chosen tool.
    fireEvent.keyDown(window, { code: 'KeyD' })
    fireEvent.keyDown(window, { code: 'Space' })
    fireEvent.keyUp(window, { code: 'Space' })
    expect(activeTool()).toBe('Diamond')

    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 10, clientY: 10 })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 60, clientY: 60 })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1 })

    expect(onElementsChange.mock.calls.at(-1)?.[0][0]).toMatchObject({
      type: 'diamond',
      w: 50,
      h: 50,
    })
  })

  it('pans with the pan tool instead of drawing', () => {
    const { canvas, onElementsChange } = setup()

    fireEvent.click(screen.getByRole('button', { name: 'Pan' }))
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 10, clientY: 10 })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 80, clientY: 40 })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1 })

    expect(onElementsChange).not.toHaveBeenCalled()
  })

  it('opens the text editor with a single click in the text tool', () => {
    const { canvas, onElementsChange } = setup()

    fireEvent.click(screen.getByRole('button', { name: 'Text' }))
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 25, clientY: 35 })

    expect(screen.getByTestId('inline-editor')).toBeTruthy()
    fireEvent.change(screen.getByTestId('inline-editor'), { target: { value: 'Label' } })
    fireEvent.keyDown(screen.getByTestId('inline-editor'), { key: 'Enter' })

    expect(onElementsChange.mock.calls.at(-1)?.[0][0]).toMatchObject({
      type: 'text',
      text: 'Label',
      x: 25,
      y: 35,
    })
  })
})
