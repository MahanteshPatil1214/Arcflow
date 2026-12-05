import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Canvas from './Canvas'
import type { Element } from './types'

function setup() {
  const onElementsChange = vi.fn()
  render(<Canvas scene={{ elements: [] }} onElementsChange={onElementsChange} />)
  return { canvas: screen.getByTestId('canvas'), onElementsChange }
}

function committedElements(onElementsChange: ReturnType<typeof vi.fn>): Element[] {
  return onElementsChange.mock.calls.at(-1)?.[0] ?? []
}

describe('Canvas drawing', () => {
  beforeEach(() => {
    // jsdom has no canvas implementation; the engine guards on a null context.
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
  })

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
