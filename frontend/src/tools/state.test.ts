import { describe, expect, it } from 'vitest'
import {
  cursorFor,
  inputMode,
  initialToolState,
  isDrawingTool,
  toolReducer,
} from './state'
import type { ToolState } from './state'

function state(overrides: Partial<ToolState> = {}): ToolState {
  return { ...initialToolState, ...overrides }
}

describe('toolReducer', () => {
  it('activates a tool from the toolbar', () => {
    const next = toolReducer(initialToolState, { type: 'activate', tool: 'rectangle' })
    expect(next.active).toBe('rectangle')
    expect(next.spacePan).toBe(false)
  })

  it('switches tools via hotkeys', () => {
    let next = toolReducer(initialToolState, { type: 'hotkey', code: 'KeyA' })
    expect(next.active).toBe('arrow')

    next = toolReducer(next, { type: 'hotkey', code: 'KeyT' })
    expect(next.active).toBe('text')

    next = toolReducer(next, { type: 'hotkey', code: 'KeyV' })
    expect(next.active).toBe('select')
  })

  it('ignores unmapped hotkeys', () => {
    const current = state({ active: 'line' })
    expect(toolReducer(current, { type: 'hotkey', code: 'KeyQ' })).toBe(current)
  })

  it('returns to select on Escape', () => {
    const next = toolReducer(state({ active: 'diamond', spacePan: true }), { type: 'escape' })
    expect(next).toEqual({ active: 'select', spacePan: false })
  })

  it('tracks Space-held panning', () => {
    const down = toolReducer(state({ active: 'rectangle' }), { type: 'space', pressed: true })
    expect(down.spacePan).toBe(true)
    expect(down.active).toBe('rectangle') // the tool is remembered

    const up = toolReducer(down, { type: 'space', pressed: false })
    expect(up.spacePan).toBe(false)
    expect(up.active).toBe('rectangle')
  })

  it('returns an unchanged state for no-ops', () => {
    const current = state({ active: 'select' })
    expect(toolReducer(current, { type: 'activate', tool: 'select' })).toBe(current)
    expect(toolReducer(current, { type: 'escape' })).toBe(current)
    expect(toolReducer(current, { type: 'space', pressed: false })).toBe(current)
  })
})

describe('inputMode', () => {
  it('pans with Space or the pan tool', () => {
    expect(inputMode(state({ active: 'pan' }))).toBe('pan')
    expect(inputMode(state({ active: 'select', spacePan: true }))).toBe('pan')
  })

  it('draws with a shape tool', () => {
    expect(inputMode(state({ active: 'rectangle' }))).toBe('draw')
    expect(inputMode(state({ active: 'freehand' }))).toBe('draw')
  })

  it('edits text with the text tool', () => {
    expect(inputMode(state({ active: 'text' }))).toBe('text')
  })

  it('selects otherwise', () => {
    expect(inputMode(initialToolState)).toBe('select')
  })
})

describe('isDrawingTool', () => {
  it('separates drawing tools from modes', () => {
    expect(isDrawingTool('ellipse')).toBe(true)
    expect(isDrawingTool('arrow')).toBe(true)
    expect(isDrawingTool('select')).toBe(false)
    expect(isDrawingTool('pan')).toBe(false)
    expect(isDrawingTool('text')).toBe(false)
  })
})

describe('cursorFor', () => {
  it('shows the grab hand while panning', () => {
    expect(cursorFor(state({ active: 'pan' }))).toBe('grab')
    expect(cursorFor(state({ spacePan: true }))).toBe('grab')
  })

  it('crosses the hair for drawing and text', () => {
    expect(cursorFor(state({ active: 'diamond' }))).toBe('crosshair')
    expect(cursorFor(state({ active: 'text' }))).toBe('crosshair')
  })

  it('is the default arrow for select', () => {
    expect(cursorFor(initialToolState)).toBe('default')
  })
})
