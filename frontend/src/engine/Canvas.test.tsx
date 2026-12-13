import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Canvas from './Canvas'
import {
  SYMBOL_SIZE,
  clearSymbolImages,
  createSymbol,
  setSymbolLoadListener,
  symbolImage,
} from '../shapes/symbol'
import { SYMBOL_MIME } from '../symbols/catalog'
import { loadLucideIcons } from '../symbols/lucideIcons'
import { createDefaultStyle, type ArrowElement, type Element, type RectangleElement } from './types'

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

describe('Canvas selection and move', () => {
  beforeEach(stubCanvas)

  const rectA: RectangleElement = {
    id: 'a',
    type: 'rectangle',
    x: 0,
    y: 0,
    w: 100,
    h: 50,
    rotation: 0,
    style: createDefaultStyle(),
  }
  const rectB: RectangleElement = {
    id: 'b',
    type: 'rectangle',
    x: 200,
    y: 0,
    w: 80,
    h: 40,
    rotation: 0,
    style: createDefaultStyle(),
  }
  const rectFar: RectangleElement = {
    id: 'far',
    type: 'rectangle',
    x: 600,
    y: 400,
    w: 50,
    h: 50,
    rotation: 0,
    style: createDefaultStyle(),
  }

  function setup() {
    const onElementsChange = vi.fn()
    const onSelectionChange = vi.fn()
    render(
      <Canvas
        scene={{ elements: [rectA, rectB, rectFar] }}
        onElementsChange={onElementsChange}
        onSelectionChange={onSelectionChange}
      />,
    )
    return {
      canvas: screen.getByTestId('canvas'),
      onElementsChange,
      onSelectionChange,
    }
  }

  function selection(onSelectionChange: ReturnType<typeof vi.fn>): string[] | null {
    return onSelectionChange.mock.calls.at(-1)?.[0] ?? null
  }

  function click(canvas: HTMLElement, x: number, y: number, options: Record<string, unknown> = {}) {
    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 1,
      clientX: x,
      clientY: y,
      ...options,
    })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1, clientX: x, clientY: y })
  }

  function drag(
    canvas: HTMLElement,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    options: Record<string, unknown> = {},
  ) {
    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 1,
      clientX: fromX,
      clientY: fromY,
      ...options,
    })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: toX, clientY: toY })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1, clientX: toX, clientY: toY })
  }

  it('click selects an element without touching elements', () => {
    const { canvas, onSelectionChange, onElementsChange } = setup()

    click(canvas, 50, 25) // inside rect A

    expect(selection(onSelectionChange)).toEqual(['a'])
    expect(onElementsChange).not.toHaveBeenCalled()
  })

  it('clicking empty canvas clears the selection', () => {
    const { canvas, onSelectionChange } = setup()

    click(canvas, 50, 25)
    click(canvas, 500, 300)

    expect(selection(onSelectionChange)).toEqual([])
  })

  it('shift-click adds and removes elements', () => {
    const { canvas, onSelectionChange } = setup()

    click(canvas, 50, 25)
    click(canvas, 220, 20, { shiftKey: true })
    expect(selection(onSelectionChange)).toEqual(['a', 'b'])

    click(canvas, 50, 25, { shiftKey: true })
    expect(selection(onSelectionChange)).toEqual(['b'])
  })

  it('box-selects everything inside the marquee', () => {
    const { canvas, onSelectionChange } = setup()

    drag(canvas, 500, 300, 10, -10)

    expect(selection(onSelectionChange)).toEqual(['a', 'b'])
  })

  it('shift box-select unions with the previous selection', () => {
    const { canvas, onSelectionChange } = setup()

    click(canvas, 620, 420) // far
    drag(canvas, 500, 300, 10, -10, { shiftKey: true })

    expect(selection(onSelectionChange)).toEqual(['far', 'a', 'b'])
  })

  it('moves the whole selection when dragging a selected element', () => {
    const { canvas, onSelectionChange, onElementsChange } = setup()

    click(canvas, 50, 25) // select A
    click(canvas, 220, 20, { shiftKey: true }) // add B
    drag(canvas, 50, 25, 150, 75) // drag A by (100, 50)

    const elements: Element[] = onElementsChange.mock.calls.at(-1)?.[0] ?? []
    expect(onElementsChange).toHaveBeenCalledTimes(1)
    expect(elements.find((el) => el.id === 'a')).toMatchObject({ x: 100, y: 50 })
    expect(elements.find((el) => el.id === 'b')).toMatchObject({ x: 300, y: 50 })
    expect(elements.find((el) => el.id === 'far')).toMatchObject({ x: 600, y: 400 })
    expect(selection(onSelectionChange)).toEqual(['a', 'b'])
  })

  it('selects and moves only the pressed element when it was not selected', () => {
    const { canvas, onSelectionChange, onElementsChange } = setup()

    drag(canvas, 220, 20, 260, 60) // press B, drag by (40, 40)

    const elements: Element[] = onElementsChange.mock.calls.at(-1)?.[0] ?? []
    expect(selection(onSelectionChange)).toEqual(['b'])
    expect(elements.find((el) => el.id === 'b')).toMatchObject({ x: 240, y: 40 })
    expect(elements.find((el) => el.id === 'a')).toMatchObject({ x: 0, y: 0 })
  })

  it('a click without movement collapses a multi-selection', () => {
    const { canvas, onSelectionChange, onElementsChange } = setup()

    click(canvas, 50, 25)
    click(canvas, 220, 20, { shiftKey: true })
    click(canvas, 50, 25) // press A inside the multi-selection

    expect(selection(onSelectionChange)).toEqual(['a'])
    expect(onElementsChange).not.toHaveBeenCalled()
  })

  it('a shift-click that adds does not collapse the selection', () => {
    const { canvas, onSelectionChange } = setup()

    click(canvas, 50, 25)
    click(canvas, 620, 420, { shiftKey: true })
    click(canvas, 220, 20, { shiftKey: true }) // add B via press

    expect(selection(onSelectionChange)).toEqual(['a', 'far', 'b'])
  })

  it('Escape clears the selection', () => {
    const { canvas, onSelectionChange } = setup()

    click(canvas, 50, 25)
    fireEvent.keyDown(window, { code: 'Escape' })

    expect(selection(onSelectionChange)).toEqual([])
  })
})

describe('Canvas resize and rotate handles', () => {
  beforeEach(stubCanvas)

  function setup(elements: Element[]) {
    const onElementsChange = vi.fn()
    const onSelectionChange = vi.fn()
    render(
      <Canvas
        scene={{ elements }}
        onElementsChange={onElementsChange}
        onSelectionChange={onSelectionChange}
      />,
    )
    return {
      canvas: screen.getByTestId('canvas'),
      onElementsChange,
      onSelectionChange,
    }
  }

  function click(canvas: HTMLElement, x: number, y: number) {
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: x, clientY: y })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1, clientX: x, clientY: y })
  }

  function drag(canvas: HTMLElement, fromX: number, fromY: number, toX: number, toY: number) {
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: fromX, clientY: fromY })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: toX, clientY: toY })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1, clientX: toX, clientY: toY })
  }

  function committed(onElementsChange: ReturnType<typeof vi.fn>): Element[] {
    return onElementsChange.mock.calls.at(-1)?.[0] ?? []
  }

  function byId(elements: Element[], id: string): Element | undefined {
    return elements.find((element) => element.id === id)
  }

  const rect: RectangleElement = {
    id: 'r',
    type: 'rectangle',
    x: 0,
    y: 0,
    w: 100,
    h: 50,
    rotation: 0,
    style: createDefaultStyle(),
  }

  it('resizes a shape by dragging its corner handle', () => {
    const { canvas, onElementsChange } = setup([rect])

    click(canvas, 50, 25) // select
    drag(canvas, 100, 50, 150, 80) // grab the se handle

    expect(onElementsChange).toHaveBeenCalledTimes(1)
    expect(byId(committed(onElementsChange), 'r')).toMatchObject({
      x: 0,
      y: 0,
      w: 150,
      h: 80,
    })
  })

  it('resizes from the north-west corner keeping the anchor', () => {
    const { canvas, onElementsChange } = setup([rect])

    click(canvas, 50, 25)
    drag(canvas, 0, 0, -20, -10) // grab the nw handle

    expect(byId(committed(onElementsChange), 'r')).toMatchObject({
      x: -20,
      y: -10,
      w: 120,
      h: 60,
    })
  })

  it('scales a line endpoint when its edge handle is dragged', () => {
    const line: Element = {
      id: 'l',
      type: 'line',
      x: 0,
      y: 0,
      w: 100,
      h: 50,
      rotation: 0,
      style: createDefaultStyle(),
      from: { x: 0, y: 0 },
      to: { x: 100, y: 50 },
    }
    const { canvas, onElementsChange } = setup([line])

    click(canvas, 50, 25) // on the segment
    drag(canvas, 100, 25, 200, 25) // east handle to double the width

    const resized = byId(committed(onElementsChange), 'l')
    expect(resized).toMatchObject({ x: 0, y: 0, w: 200, h: 50 })
    expect(resized?.type === 'line' && resized.from).toEqual({ x: 0, y: 0 })
    expect(resized?.type === 'line' && resized.to).toEqual({ x: 200, y: 50 })
  })

  it('rotates a shape around its centre with the rotate handle', () => {
    const { canvas, onElementsChange } = setup([rect])

    click(canvas, 50, 25)
    drag(canvas, 50, -26, 150, 25) // rotate handle: up → right (quarter turn)

    expect(byId(committed(onElementsChange), 'r')).toMatchObject({
      rotation: 90,
    })
  })

  it('pressing where a handle would be moves the multi-selection instead', () => {
    const other: RectangleElement = { ...rect, id: 'b', x: 200 }
    const { canvas, onElementsChange } = setup([rect, other])

    click(canvas, 50, 25) // select A
    fireEvent.pointerDown(canvas, {
      button: 0,
      pointerId: 1,
      clientX: 220,
      clientY: 20,
      shiftKey: true,
    })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1, clientX: 220, clientY: 20 })

    // Two selected → no handles; pressing A's corner moves both elements.
    drag(canvas, 100, 50, 150, 80)

    const elements = committed(onElementsChange)
    expect(byId(elements, 'r')).toMatchObject({ x: 50, y: 30, w: 100, h: 50 })
    expect(byId(elements, 'b')).toMatchObject({ x: 250, y: 30, w: 100, h: 50 })
  })

  it('a press outside any handle on a single selection still selects/moves', () => {
    const { canvas, onElementsChange } = setup([rect])

    click(canvas, 50, 25) // select
    drag(canvas, 50, 25, 75, 45) // move by (25, 20), far from the se handle

    expect(byId(committed(onElementsChange), 'r')).toMatchObject({
      x: 25,
      y: 20,
      w: 100,
      h: 50,
    })
  })
})

describe('Canvas style panel', () => {
  beforeEach(stubCanvas)

  const rectA: RectangleElement = {
    id: 'a',
    type: 'rectangle',
    x: 0,
    y: 0,
    w: 100,
    h: 50,
    rotation: 0,
    style: createDefaultStyle(),
  }
  const rectB: RectangleElement = { ...rectA, id: 'b', x: 200 }

  function setup() {
    const onElementsChange = vi.fn()
    const onSelectionChange = vi.fn()
    render(
      <Canvas
        scene={{ elements: [rectA, rectB] }}
        onElementsChange={onElementsChange}
        onSelectionChange={onSelectionChange}
      />,
    )
    return {
      canvas: screen.getByTestId('canvas'),
      onElementsChange,
      onSelectionChange,
    }
  }

  function click(canvas: HTMLElement, x: number, y: number, shiftKey = false) {
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: x, clientY: y, shiftKey })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1, clientX: x, clientY: y })
  }

  function drag(canvas: HTMLElement, fromX: number, fromY: number, toX: number, toY: number) {
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: fromX, clientY: fromY })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: toX, clientY: toY })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1, clientX: toX, clientY: toY })
  }

  it('shows the panel only while something is selected', () => {
    const { canvas } = setup()

    expect(screen.queryByRole('group', { name: 'Style' })).toBeNull()

    click(canvas, 50, 25)
    expect(screen.getByRole('group', { name: 'Style' })).toBeTruthy()

    click(canvas, 500, 300) // empty ? clears
    expect(screen.queryByRole('group', { name: 'Style' })).toBeNull()
  })

  it('applies style changes to every selected element', () => {
    const { canvas, onElementsChange } = setup()

    drag(canvas, 500, 300, -10, -10) // box-select both
    fireEvent.change(screen.getByLabelText('Stroke width'), { target: { value: '7' } })
    fireEvent.change(screen.getByLabelText('Stroke'), { target: { value: '#ff0000' } })

    const elements: Element[] = onElementsChange.mock.calls.at(-1)?.[0] ?? []
    expect(onElementsChange).toHaveBeenCalledTimes(2)
    expect(elements.find((el) => el.id === 'a')?.style).toMatchObject({
      strokeWidth: 7,
      stroke: '#ff0000',
    })
    expect(elements.find((el) => el.id === 'b')?.style).toMatchObject({
      strokeWidth: 7,
      stroke: '#ff0000',
    })
  })

  it('shows font controls when the selection has a text element', () => {
    const text: Element = {
      id: 't',
      type: 'text',
      x: 400,
      y: 400,
      w: 40,
      h: 20,
      rotation: 0,
      style: createDefaultStyle(),
      text: 'Hi',
    }
    const onElementsChange = vi.fn()
    render(
      <Canvas
        scene={{ elements: [rectA, text] }}
        onElementsChange={onElementsChange}
        onSelectionChange={vi.fn()}
      />,
    )
    const canvas = screen.getByTestId('canvas')

    expect(screen.queryByLabelText('Font size')).toBeNull()

    click(canvas, 410, 410) // select the text
    fireEvent.change(screen.getByLabelText('Font size'), { target: { value: '32' } })

    const elements: Element[] = onElementsChange.mock.calls.at(-1)?.[0] ?? []
    expect(elements.find((el) => el.id === 't')?.style.fontSize).toBe(32)
    // Non-selected element untouched
    expect(elements.find((el) => el.id === 'a')?.style.fontSize).toBe(createDefaultStyle().fontSize)
  })
})

describe('Canvas bound connectors', () => {
  beforeEach(stubCanvas)

  const rectA: RectangleElement = {
    id: 'a',
    type: 'rectangle',
    x: 0,
    y: 0,
    w: 100,
    h: 50,
    rotation: 0,
    style: createDefaultStyle(),
  }

  function setup() {
    const onElementsChange = vi.fn()
    render(
      <Canvas
        scene={{ elements: [rectA] }}
        onElementsChange={onElementsChange}
        onSelectionChange={vi.fn()}
      />,
    )
    return { canvas: screen.getByTestId('canvas'), onElementsChange }
  }

  function drag(canvas: HTMLElement, fromX: number, fromY: number, toX: number, toY: number) {
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: fromX, clientY: fromY })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: toX, clientY: toY })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1, clientX: toX, clientY: toY })
  }

  function committed(onElementsChange: ReturnType<typeof vi.fn>): Element[] {
    return onElementsChange.mock.calls.at(-1)?.[0] ?? []
  }

  it('binds a drawn arrow to the shape under it and follows when the shape moves', () => {
    const { canvas, onElementsChange } = setup()

    // Draw an arrow starting inside the rectangle, ending in empty space.
    fireEvent.click(screen.getByRole('button', { name: 'Arrow' }))
    drag(canvas, 50, 25, 300, 100)

    const drawn = committed(onElementsChange)
    const arrow = drawn.find((el) => el.id !== 'a') as ArrowElement
    expect(arrow.type).toBe('arrow')
    expect(arrow.fromId).toBe('a')
    expect(arrow.toId).toBeUndefined()
    // Start snapped onto the rectangle's border (right edge, y = 40).
    expect(arrow.from).toEqual({ x: 100, y: 40 })

    // Move the rectangle by (50, 50) — the arrow must stay attached.
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    drag(canvas, 10, 10, 60, 60)

    const moved = committed(onElementsChange)
    const movedRect = moved.find((el) => el.id === 'a')
    const movedArrow = moved.find((el) => el.id === arrow.id) as ArrowElement
    expect(movedRect).toMatchObject({ x: 50, y: 50 })

    // Rect centre (100,75) -> towards (300,100) hits the right edge at (150,81.25).
    expect(movedArrow.from).toEqual({ x: 150, y: 81.25 })
    expect(movedArrow.x).toBe(150)
    expect(movedArrow.y).toBe(81.25)
    expect(movedArrow.to).toEqual({ x: 300, y: 100 })
  })

  it('an arrow drawn in empty space stays free', () => {
    const { canvas, onElementsChange } = setup()

    fireEvent.click(screen.getByRole('button', { name: 'Arrow' }))
    drag(canvas, 400, 300, 500, 350)

    const arrow = committed(onElementsChange).find((el) => el.id !== 'a') as ArrowElement
    expect(arrow.fromId).toBeUndefined()
    expect(arrow.toId).toBeUndefined()
    expect(arrow.from).toEqual({ x: 400, y: 300 })
  })
})

describe('Canvas undo and redo', () => {
  beforeEach(stubCanvas)

  const rectA: RectangleElement = {
    id: 'a',
    type: 'rectangle',
    x: 0,
    y: 0,
    w: 100,
    h: 50,
    rotation: 0,
    style: createDefaultStyle(),
  }

  function setup() {
    const onElementsChange = vi.fn()
    render(
      <Canvas
        scene={{ elements: [rectA] }}
        onElementsChange={onElementsChange}
        onSelectionChange={vi.fn()}
      />,
    )
    return { canvas: screen.getByTestId('canvas'), onElementsChange }
  }

  function click(canvas: HTMLElement, x: number, y: number) {
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: x, clientY: y })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1, clientX: x, clientY: y })
  }

  function drag(canvas: HTMLElement, fromX: number, fromY: number, toX: number, toY: number) {
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: fromX, clientY: fromY })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: toX, clientY: toY })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1, clientX: toX, clientY: toY })
  }

  function lastElements(onElementsChange: ReturnType<typeof vi.fn>): Element[] {
    return onElementsChange.mock.calls.at(-1)?.[0] ?? []
  }

  function rectById(elements: Element[]): Element | undefined {
    return elements.find((el) => el.id === 'a')
  }

  it('ctrl+z undoes a move and ctrl+y redoes it', () => {
    const { canvas, onElementsChange } = setup()

    drag(canvas, 10, 10, 60, 60) // move by (50, 50)
    expect(rectById(lastElements(onElementsChange))).toMatchObject({ x: 50, y: 50 })

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(rectById(lastElements(onElementsChange))).toMatchObject({ x: 0, y: 0 })

    fireEvent.keyDown(window, { key: 'y', ctrlKey: true })
    expect(rectById(lastElements(onElementsChange))).toMatchObject({ x: 50, y: 50 })

    // Undo, then redo with Shift+Ctrl+Z.
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(rectById(lastElements(onElementsChange))).toMatchObject({ x: 0, y: 0 })
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true, shiftKey: true })
    expect(rectById(lastElements(onElementsChange))).toMatchObject({ x: 50, y: 50 })
  })

  it('undo removes a freshly drawn element and redo restores it', () => {
    const { canvas, onElementsChange } = setup()

    fireEvent.click(screen.getByRole('button', { name: 'Rect' }))
    drag(canvas, 200, 200, 300, 280)
    expect(lastElements(onElementsChange)).toHaveLength(2)

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(lastElements(onElementsChange)).toHaveLength(1)

    fireEvent.keyDown(window, { key: 'y', ctrlKey: true })
    expect(lastElements(onElementsChange)).toHaveLength(2)
  })

  it('coalesced style edits undo in a single step', () => {
    const { canvas, onElementsChange } = setup()

    click(canvas, 50, 25) // select the rectangle
    fireEvent.change(screen.getByLabelText('Stroke width'), { target: { value: '7' } })
    fireEvent.change(screen.getByLabelText('Stroke width'), { target: { value: '8' } })
    expect(lastElements(onElementsChange)[0].style.strokeWidth).toBe(8)

    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(lastElements(onElementsChange)[0].style.strokeWidth).toBe(
      createDefaultStyle().strokeWidth,
    )
  })

  it('a new action clears the redo stack', () => {
    const { canvas, onElementsChange } = setup()

    fireEvent.click(screen.getByRole('button', { name: 'Rect' }))
    drag(canvas, 200, 200, 300, 280)
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(lastElements(onElementsChange)).toHaveLength(1)

    // Fresh action: draw another rectangle instead of redoing.
    drag(canvas, 400, 400, 450, 450)
    expect(lastElements(onElementsChange)).toHaveLength(2)

    fireEvent.keyDown(window, { key: 'y', ctrlKey: true })
    expect(lastElements(onElementsChange)).toHaveLength(2) // nothing to redo
  })
})

describe('Canvas clipboard, grouping, z-order and snap', () => {
  beforeEach(stubCanvas)

  const rectA: RectangleElement = {
    id: 'a',
    type: 'rectangle',
    x: 0,
    y: 0,
    w: 100,
    h: 50,
    rotation: 0,
    style: createDefaultStyle(),
  }
  const rectB: RectangleElement = { ...rectA, id: 'b', x: 200 }

  function setup() {
    const onElementsChange = vi.fn()
    const onSelectionChange = vi.fn()
    render(
      <Canvas
        scene={{ elements: [rectA, rectB] }}
        onElementsChange={onElementsChange}
        onSelectionChange={onSelectionChange}
      />,
    )
    return {
      canvas: screen.getByTestId('canvas'),
      onElementsChange,
      onSelectionChange,
    }
  }

  function click(canvas: HTMLElement, x: number, y: number, options: Record<string, unknown> = {}) {
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: x, clientY: y, ...options })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1, clientX: x, clientY: y, ...options })
  }

  function drag(canvas: HTMLElement, fromX: number, fromY: number, toX: number, toY: number) {
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: fromX, clientY: fromY })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: toX, clientY: toY })
    fireEvent.pointerUp(canvas, { button: 0, pointerId: 1, clientX: toX, clientY: toY })
  }

  function lastElements(onElementsChange: ReturnType<typeof vi.fn>): Element[] {
    return onElementsChange.mock.calls.at(-1)?.[0] ?? []
  }

  function lastSelection(onSelectionChange: ReturnType<typeof vi.fn>): string[] {
    return onSelectionChange.mock.calls.at(-1)?.[0] ?? []
  }

  function keyDown(init: Record<string, unknown>) {
    fireEvent.keyDown(window, init)
  }

  it('copies and pastes with fresh ids and a grid-step offset', () => {
    const { canvas, onElementsChange, onSelectionChange } = setup()

    click(canvas, 50, 25) // select A
    keyDown({ key: 'c', ctrlKey: true })
    keyDown({ key: 'v', ctrlKey: true })

    const elements = lastElements(onElementsChange)
    expect(elements).toHaveLength(3)
    const pasted = elements[2]
    expect(pasted.id).not.toBe('a')
    expect(pasted).toMatchObject({ x: 10, y: 10 })
    expect(lastSelection(onSelectionChange)).toEqual([pasted.id])
  })

  it('duplicates the selection with Ctrl+D', () => {
    const { canvas, onElementsChange, onSelectionChange } = setup()

    click(canvas, 50, 25)
    keyDown({ key: 'd', ctrlKey: true })

    const elements = lastElements(onElementsChange)
    expect(elements).toHaveLength(3)
    expect(elements[2]).toMatchObject({ id: expect.any(String), x: 10, y: 10 })
    expect(lastSelection(onSelectionChange)).toEqual([elements[2].id])
  })

  it('deletes the selection with the Delete key', () => {
    const { canvas, onElementsChange, onSelectionChange } = setup()

    click(canvas, 50, 25)
    keyDown({ key: 'Delete' })

    expect(lastElements(onElementsChange).map((el) => el.id)).toEqual(['b'])
    expect(lastSelection(onSelectionChange)).toEqual([])
  })

  it('groups selection so a click selects and moves the whole group', () => {
    const { canvas, onElementsChange, onSelectionChange } = setup()

    click(canvas, 50, 25) // select A
    click(canvas, 220, 20, { shiftKey: true }) // add B
    keyDown({ key: 'g', ctrlKey: true })

    const grouped = lastElements(onElementsChange)
    expect(grouped[0].groupId).toBeDefined()
    expect(grouped[0].groupId).toBe(grouped[1].groupId)

    // A fresh click on a member selects the whole group...
    keyDown({ code: 'Escape' })
    click(canvas, 50, 25)
    expect(lastSelection(onSelectionChange)).toEqual(['a', 'b'])

    // ...and dragging the member moves the group.
    drag(canvas, 50, 25, 100, 75)
    const moved = lastElements(onElementsChange)
    expect(moved.find((el) => el.id === 'a')).toMatchObject({ x: 50, y: 50 })
    expect(moved.find((el) => el.id === 'b')).toMatchObject({ x: 250, y: 50 })

    // Ungroup: a click selects only the pressed element again.
    keyDown({ key: 'g', ctrlKey: true, shiftKey: true })
    keyDown({ code: 'Escape' })
    click(canvas, 75, 75) // inside moved A (50..150, 50..100)
    expect(lastSelection(onSelectionChange)).toEqual(['a'])
  })

  it('reorders with the z-order shortcuts', () => {
    const { canvas, onElementsChange } = setup()

    click(canvas, 50, 25) // select A
    keyDown({ code: 'BracketRight', key: '}', ctrlKey: true, shiftKey: true })
    expect(lastElements(onElementsChange).map((el) => el.id)).toEqual(['b', 'a'])

    keyDown({ code: 'BracketLeft', key: '{', ctrlKey: true, shiftKey: true })
    expect(lastElements(onElementsChange).map((el) => el.id)).toEqual(['a', 'b'])

    keyDown({ code: 'BracketRight', key: ']', ctrlKey: true })
    expect(lastElements(onElementsChange).map((el) => el.id)).toEqual(['b', 'a'])

    keyDown({ code: 'BracketLeft', key: '[', ctrlKey: true })
    expect(lastElements(onElementsChange).map((el) => el.id)).toEqual(['a', 'b'])
  })

  it('snaps drawing and moves once snap is toggled on', () => {
    const { canvas, onElementsChange } = setup()

    keyDown({ code: 'Quote', key: "'", ctrlKey: true }) // toggle snapping

    fireEvent.click(screen.getByRole('button', { name: 'Rect' }))
    drag(canvas, 13, 17, 47, 53)
    const drawn = lastElements(onElementsChange).find((el) => el.id !== 'a' && el.id !== 'b')
    expect(drawn).toMatchObject({ x: 10, y: 20, w: 40, h: 30 })

    // Move it: primary (10,20) + raw delta (11,11) snaps to (20,30).
    // Drag from the centre: near a handle would resize instead.
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    click(canvas, 30, 35) // centre of the drawn rect
    drag(canvas, 30, 35, 41, 46)
    const moved = lastElements(onElementsChange).find((el) => el.id === drawn?.id)
    expect(moved).toMatchObject({ x: 20, y: 30 })
  })
})

describe('Canvas export and import', () => {
  beforeEach(stubCanvas)

  afterEach(() => {
    vi.restoreAllMocks()
    const urlCompat = URL as unknown as Record<string, unknown>
    delete urlCompat.createObjectURL
    delete urlCompat.revokeObjectURL
  })

  /** Capture download blobs and the anchors they were attached to. */
  function captureDownloads() {
    const blobs: Blob[] = []
    const anchors: HTMLAnchorElement[] = []
    const createElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const element = createElement(tag)
      if (tag === 'a') anchors.push(element as HTMLAnchorElement)
      return element
    }) as typeof document.createElement)
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: (blob: Blob) => {
        blobs.push(blob)
        return `blob:${blobs.length}`
      },
    })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    return { blobs, anchors }
  }

  function renderWithScene() {
    const onElementsChange = vi.fn()
    render(
      <Canvas
        scene={{
          elements: [
            {
              id: 'r1',
              type: 'rectangle',
              x: 10,
              y: 20,
              w: 100,
              h: 50,
              rotation: 0,
              style: createDefaultStyle(),
            },
          ],
        }}
        onElementsChange={onElementsChange}
      />,
    )
    return { onElementsChange }
  }

  it('exports the scene as JSON', async () => {
    renderWithScene()
    const { blobs, anchors } = captureDownloads()

    fireEvent.click(screen.getByRole('button', { name: 'Export JSON' }))

    expect(blobs).toHaveLength(1)
    expect(anchors[0].download).toBe('scene.json')
    const parsed = JSON.parse(await blobs[0].text()) as Element[]
    expect(parsed).toHaveLength(1)
    expect(parsed[0]).toMatchObject({ id: 'r1', type: 'rectangle' })
  })

  it('exports the scene as SVG', async () => {
    renderWithScene()
    const { blobs, anchors } = captureDownloads()

    fireEvent.click(screen.getByRole('button', { name: 'Export SVG' }))

    expect(anchors[0].download).toBe('scene.svg')
    const svg = await blobs[0].text()
    expect(svg).toContain('<svg xmlns=')
    expect(svg).toContain('<rect x="10" y="20"')
  })

  it('reports an error when PNG export is unavailable', () => {
    renderWithScene() // stubbed context: exportPNG throws

    fireEvent.click(screen.getByRole('button', { name: 'Export PNG' }))

    expect(screen.getByRole('alert').textContent).toContain('no 2D canvas context')
  })

  it('imports a JSON file, replacing the scene', async () => {
    const { onElementsChange } = renderWithScene()
    const json = JSON.stringify([
      {
        id: 'x1',
        type: 'ellipse',
        x: 5,
        y: 6,
        w: 7,
        h: 8,
        rotation: 0,
        style: createDefaultStyle(),
      },
    ])
    const file = new File([json], 'scene.json', { type: 'application/json' })

    fireEvent.change(screen.getByTestId('import-input'), { target: { files: [file] } })

    await waitFor(() => expect(onElementsChange).toHaveBeenCalled())
    expect(committedElements(onElementsChange)).toHaveLength(1)
    expect(committedElements(onElementsChange)[0]).toMatchObject({
      id: 'x1',
      type: 'ellipse',
      x: 5,
      y: 6,
    })
  })

  it('surfaces an error for an invalid JSON file', async () => {
    renderWithScene()
    const file = new File(['not json'], 'broken.json', { type: 'application/json' })

    fireEvent.change(screen.getByTestId('import-input'), { target: { files: [file] } })

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Invalid JSON')
  })
})

describe('Canvas symbol rendering', () => {
  const definition = {
    id: 'flowchart/process',
    name: 'Process',
    category: 'Flowchart',
    tags: ['step'],
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24"/></svg>',
  }

  const originalContext = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')
  const originalObserver = (window as unknown as { ResizeObserver?: unknown }).ResizeObserver

  /** jsdom has no ResizeObserver; report a fixed viewport once observed. */
  class MockResizeObserver {
    private readonly callback: ResizeObserverCallback

    constructor(callback: ResizeObserverCallback) {
      this.callback = callback
    }

    observe(): void {
      this.callback(
        [{ contentRect: { width: 800, height: 600 } }] as unknown as ResizeObserverEntry[],
        this as unknown as ResizeObserver,
      )
    }
    disconnect(): void {}
  }

  function mockContext() {
    return {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      fillText: vi.fn(),
      drawImage: vi.fn(),
      setLineDash: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
    } as unknown as CanvasRenderingContext2D & Record<string, ReturnType<typeof vi.fn>>
  }

  beforeEach(() => {
    Object.defineProperty(window, 'ResizeObserver', {
      configurable: true,
      value: MockResizeObserver,
    })
  })

  afterEach(() => {
    if (originalContext) {
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', originalContext)
    }
    if (originalObserver === undefined) {
      delete (window as unknown as { ResizeObserver?: unknown }).ResizeObserver
    } else {
      Object.defineProperty(window, 'ResizeObserver', {
        configurable: true,
        value: originalObserver,
      })
    }
    setSymbolLoadListener(null)
    clearSymbolImages()
  })

  it('draws a placed symbol once its image has decoded', () => {
    const ctx = mockContext()
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: () => ctx,
    })
    // Pre-decode the symbol image so the draw path uses drawImage.
    const image = symbolImage(definition.svg)
    if (!image) throw new Error('expected a symbol image')
    Object.defineProperty(image, 'complete', { configurable: true, value: true })
    Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 64 })

    const element = createSymbol(definition, { x: 30, y: 40 })
    render(<Canvas scene={{ elements: [element] }} onElementsChange={vi.fn()} />)

    expect(ctx.drawImage).toHaveBeenCalledWith(image, 30, 40, SYMBOL_SIZE, SYMBOL_SIZE)
  })

  it('falls back to a placeholder while the image is decoding', () => {
    const ctx = mockContext()
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: () => ctx,
    })

    render(<Canvas scene={{ elements: [createSymbol(definition, { x: 0, y: 0 })] }} />)

    expect(ctx.drawImage).not.toHaveBeenCalled()
    expect(ctx.strokeRect).toHaveBeenCalledWith(0, 0, SYMBOL_SIZE, SYMBOL_SIZE)
  })

  it('repaints when the symbol image finishes loading', async () => {
    const ctx = mockContext()
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: () => ctx,
    })

    render(<Canvas scene={{ elements: [createSymbol(definition, { x: 5, y: 5 })] }} />)
    expect(ctx.drawImage).not.toHaveBeenCalled()

    // Decode completes: the listener registered by the Canvas must repaint.
    const image = symbolImage(definition.svg)
    if (!image) throw new Error('expected a symbol image')
    Object.defineProperty(image, 'complete', { configurable: true, value: true })
    Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 64 })
    await act(async () => {
      image.onload?.(new Event('load'))
    })

    expect(ctx.drawImage).toHaveBeenCalledWith(image, 5, 5, SYMBOL_SIZE, SYMBOL_SIZE)
  })
})

describe('Canvas symbol drag and drop', () => {
  beforeEach(stubCanvas)

  function dataTransfer() {
    return {
      data: {} as Record<string, string>,
      types: [SYMBOL_MIME],
      effectAllowed: 'uninitialized' as string,
      setData(type: string, value: string) {
        this.data[type] = value
      },
      getData(type: string) {
        return this.data[type] ?? ''
      },
    }
  }

  /**
   * Dispatch a drop at a screen point. jsdom has no DragEvent constructor,
   * so fireEvent would lose clientX — a hand-built event is required.
   */
  function dropAt(
    canvas: HTMLElement,
    transfer: ReturnType<typeof dataTransfer>,
    clientX: number,
    clientY: number,
  ): Event {
    const drop = new Event('drop', { bubbles: true, cancelable: true })
    Object.assign(drop, { clientX, clientY, dataTransfer: transfer })
    fireEvent(canvas, drop)
    return drop
  }

  it('places a symbol centred under the drop point', () => {
    const { canvas, onElementsChange } = setup()
    const transfer = dataTransfer()
    transfer.setData(SYMBOL_MIME, 'basics/card')

    // dragover must preventDefault before the browser will accept the drop.
    expect(fireEvent.dragOver(canvas, { dataTransfer: transfer })).toBe(false)
    expect(dropAt(canvas, transfer, 100, 80).defaultPrevented).toBe(true)

    expect(committedElements(onElementsChange)).toHaveLength(1)
    expect(committedElements(onElementsChange)[0]).toMatchObject({
      type: 'symbol',
      symbolId: 'basics/card',
      x: 100 - SYMBOL_SIZE / 2,
      y: 80 - SYMBOL_SIZE / 2,
      w: SYMBOL_SIZE,
      h: SYMBOL_SIZE,
    })
    expect(committedElements(onElementsChange)[0].id).toBeTruthy()
  })

  it('ignores drops that do not resolve to a catalog symbol', () => {
    const { canvas, onElementsChange } = setup()
    const transfer = dataTransfer()
    transfer.setData(SYMBOL_MIME, 'nope/missing')

    dropAt(canvas, transfer, 100, 80)

    expect(onElementsChange).not.toHaveBeenCalled()
  })

  it('places a symbol from any registered set', () => {
    const { canvas, onElementsChange } = setup()
    const transfer = dataTransfer()
    transfer.setData(SYMBOL_MIME, 'uml/class')

    dropAt(canvas, transfer, 200, 150)

    expect(committedElements(onElementsChange)[0]).toMatchObject({
      type: 'symbol',
      symbolId: 'uml/class',
      x: 200 - SYMBOL_SIZE / 2,
      y: 150 - SYMBOL_SIZE / 2,
      w: SYMBOL_SIZE,
      h: SYMBOL_SIZE,
    })
  })

  it('places a lazily-loaded general icon', async () => {
    await loadLucideIcons() // the chunk the sidebar would fetch on first search

    const { canvas, onElementsChange } = setup()
    const transfer = dataTransfer()
    transfer.setData(SYMBOL_MIME, 'lucide/arrow-right')

    dropAt(canvas, transfer, 50, 60)

    expect(committedElements(onElementsChange)[0]).toMatchObject({
      type: 'symbol',
      symbolId: 'lucide/arrow-right',
      x: 50 - SYMBOL_SIZE / 2,
      y: 60 - SYMBOL_SIZE / 2,
      w: SYMBOL_SIZE,
      h: SYMBOL_SIZE,
    })
  })
})

describe('Canvas presence', () => {
  beforeEach(stubCanvas)

  it('draws a peer cursor at its position in the scene', () => {
    render(
      <Canvas
        scene={{ elements: [] }}
        cursors={[{ id: 'u2', name: 'Grace', color: '#059669', x: 40, y: 60 }]}
      />,
    )

    const cursor = screen.getByTestId('remote-cursor')
    expect(cursor).toHaveAttribute('data-user', 'Grace')
    expect(cursor).toHaveTextContent('Grace')
    // The camera starts at the origin, so scene and screen coordinates match.
    expect(cursor).toHaveStyle({ left: '40px', top: '60px' })
  })

  it('reports the pointer in scene coordinates and clears it on leave', () => {
    const onCursorMove = vi.fn()
    render(<Canvas scene={{ elements: [] }} onCursorMove={onCursorMove} />)
    const canvas = screen.getByTestId('canvas')

    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 100, clientY: 50 })
    expect(onCursorMove).toHaveBeenLastCalledWith({ x: 100, y: 50 })

    fireEvent.pointerLeave(canvas)
    expect(onCursorMove).toHaveBeenLastCalledWith(null)
  })

  it('draws nothing when no peers are present', () => {
    render(<Canvas scene={{ elements: [] }} cursors={[]} />)
    expect(screen.queryByTestId('remote-cursor')).not.toBeInTheDocument()
  })
})

describe('Canvas collaboration sync', () => {
  beforeEach(stubCanvas)

  const SYNCED: RectangleElement = {
    id: 'remote-1',
    type: 'rectangle',
    x: 10,
    y: 10,
    w: 100,
    h: 50,
    rotation: 0,
    text: 'from a friend',
    style: createDefaultStyle(),
  }

  it('applies a scene pushed in from outside without echoing it back', () => {
    const onElementsChange = vi.fn()
    const { rerender } = render(
      <Canvas scene={{ elements: [] }} onElementsChange={onElementsChange} />,
    )
    const canvas = screen.getByTestId('canvas')

    rerender(
      <Canvas
        scene={{ elements: [] }}
        syncedElements={[SYNCED]}
        onElementsChange={onElementsChange}
      />,
    )
    // The remote scene itself is not echoed back to the sync layer …
    expect(onElementsChange).not.toHaveBeenCalled()

    // … but the canvas now holds it: the next local draw commits both.
    fireEvent.keyDown(window, { code: 'KeyR' })
    fireEvent.pointerDown(canvas, { button: 0, pointerId: 1, clientX: 20, clientY: 20 })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 120, clientY: 90 })
    fireEvent.pointerUp(canvas, { pointerId: 1 })

    expect(committedElements(onElementsChange).map((element) => element.id)).toContain('remote-1')
  })
})
