/**
 * Tool state machine: which tool is active (select, pan, text or a shape
 * tool) and whether Space temporarily forces panning.
 *
 * The reducer is pure so the rules are testable without React; the Canvas
 * wires it to keyboard, pointer and toolbar input.
 */

/** Tools that create an element by dragging. */
export type DrawingTool =
  | 'rectangle'
  | 'ellipse'
  | 'diamond'
  | 'line'
  | 'arrow'
  | 'freehand'

/** Every tool the toolbar can select. */
export type ToolId = 'select' | 'pan' | 'text' | DrawingTool

export interface ToolState {
  /** The tool chosen in the toolbar or via a hotkey. */
  active: ToolId
  /** True while Space is held: temporary pan regardless of `active`. */
  spacePan: boolean
}

export type ToolEvent =
  | { type: 'activate'; tool: ToolId }
  | { type: 'hotkey'; code: string }
  | { type: 'escape' }
  | { type: 'space'; pressed: boolean }

/** Keyboard shortcuts: `KeyboardEvent.code` → tool. */
export const TOOL_HOTKEYS: Record<string, ToolId> = {
  KeyV: 'select',
  KeyH: 'pan',
  KeyR: 'rectangle',
  KeyO: 'ellipse',
  KeyD: 'diamond',
  KeyL: 'line',
  KeyA: 'arrow',
  KeyF: 'freehand',
  KeyT: 'text',
}

export const initialToolState: ToolState = { active: 'select', spacePan: false }

export function toolReducer(state: ToolState, event: ToolEvent): ToolState {
  switch (event.type) {
    case 'activate':
      return state.active === event.tool ? state : { ...state, active: event.tool }
    case 'hotkey': {
      const tool = TOOL_HOTKEYS[event.code]
      return tool ? toolReducer(state, { type: 'activate', tool }) : state
    }
    case 'escape':
      return state.active === 'select' && !state.spacePan
        ? state
        : { ...state, active: 'select', spacePan: false }
    case 'space':
      return state.spacePan === event.pressed ? state : { ...state, spacePan: event.pressed }
  }
}

export function isDrawingTool(tool: ToolId): tool is DrawingTool {
  return tool !== 'select' && tool !== 'pan' && tool !== 'text'
}

/** What pointer input does right now, derived from the tool state. */
export type InputMode = 'pan' | 'draw' | 'text' | 'select'

export function inputMode(state: ToolState): InputMode {
  if (state.spacePan || state.active === 'pan') return 'pan'
  if (state.active === 'text') return 'text'
  if (state.active === 'select') return 'select'
  return 'draw'
}

/** Canvas cursor for a tool state (an active pan shows the grab hand). */
export function cursorFor(state: ToolState): string {
  switch (inputMode(state)) {
    case 'pan':
      return 'grab'
    case 'draw':
    case 'text':
      return 'crosshair'
    case 'select':
      return 'default'
  }
}
