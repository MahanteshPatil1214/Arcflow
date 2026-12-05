import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { registerShapes } from '../shapes'
import { LINE_HEIGHT_FACTOR } from '../shapes/label'
import { createText, measureText } from '../shapes/text'
import Toolbar from '../tools/Toolbar'
import { commitDraft, createDraft, updateDraft } from '../tools/drawing'
import {
  cursorFor,
  initialToolState,
  inputMode,
  isDrawingTool,
  toolReducer,
  TOOL_HOTKEYS,
} from '../tools/state'
import { screenToWorld, type Camera, initialCamera, panBy, zoomAt } from './camera'
import { demoScene } from './demoScene'
import { render } from './renderer'
import { elementAtPoint } from './registry'
import type { Element, ElementType, Point, Scene, Style } from './types'

// Built-in shapes register themselves with the engine's shape registry.
registerShapes()

const WHEEL_ZOOM_SPEED = 0.002

function isTypingTarget(): boolean {
  const el = document.activeElement
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLElement && el.isContentEditable)
  )
}

interface CanvasProps {
  /** Initial elements; defaults to the Phase 1 demo scene. */
  scene?: Scene
  /** Called whenever a drawn element has been committed. */
  onElementsChange?: (elements: Element[]) => void
}

/** An open inline text edit (double-click to edit — Phase 1.6). */
interface EditingState {
  /** Id of the element being edited (the id a new text element will get). */
  id: string
  value: string
  /** World-space box the editor overlays. */
  box: { x: number; y: number; w: number; h: number }
  /** False when the element only exists once the edit is committed. */
  existing: boolean
  elementType: ElementType
  style: Style
}

/**
 * The infinite canvas viewport: dot grid background, camera controls,
 * the tool toolbar and inline text editing.
 *
 * Camera:
 * - Wheel: pan (two-finger scroll / trackpad)
 * - Ctrl/Cmd + wheel (or trackpad pinch): zoom at the cursor
 * - Space + drag, middle-button drag, or the Pan tool: pan
 *
 * Tools (toolbar buttons or hotkeys, see `TOOL_HOTKEYS`):
 * - V select · H pan · R rect · O ellipse · D diamond
 * - L line · A arrow · F freehand · T text · Escape resets to select
 * - Shape tools: drag to draw
 * - Text tool: click to add text; double-click any element to edit it
 */
export default function Canvas({ scene = demoScene, onElementsChange }: CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef(false)
  const draftRef = useRef<Element | null>(null)
  const draftOriginRef = useRef<Point>({ x: 0, y: 0 })
  const panningRef = useRef(false)
  const panLastRef = useRef({ x: 0, y: 0 })
  const elementsRef = useRef<Element[]>(scene.elements)
  // The ref is the commit-time source of truth: blur can fire during
  // unmount after Escape, when the state closure is already stale.
  const editingRef = useRef<EditingState | null>(null)

  const [toolState, dispatchTool] = useReducer(toolReducer, initialToolState)
  const [camera, setCamera] = useState<Camera>(initialCamera)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [elements, setElements] = useState<Element[]>(scene.elements)
  const [draft, setDraftState] = useState<Element | null>(null)
  const [editing, setEditing] = useState<EditingState | null>(null)

  const closeEditing = () => {
    editingRef.current = null
    setEditing(null)
  }

  const applyElements = (next: Element[]) => {
    elementsRef.current = next
    setElements(next)
    onElementsChange?.(next)
  }

  /**
   * Finish an inline edit: write the text into the element (or create the
   * new text element). Empty new text is discarded; empty existing text
   * clears the element's label/content.
   */
  const commitEditing = () => {
    const current = editingRef.current
    if (!current) return
    closeEditing()

    if (!current.existing) {
      if (!current.value) return
      applyElements([
        ...elementsRef.current,
        createText({ x: current.box.x, y: current.box.y }, current.value),
      ])
      return
    }

    const existing = elementsRef.current.find((el) => el.id === current.id)
    if (!existing || (existing.text ?? '') === current.value) return

    const updated: Element =
      existing.type === 'text'
        ? {
            ...existing,
            text: current.value,
            ...measureText(current.value, existing.style.fontSize),
          }
        : { ...existing, text: current.value }
    applyElements(elementsRef.current.map((el) => (el.id === current.id ? updated : el)))
  }

  /** Start an inline edit for a brand-new text element at `world`. */
  const openTextEditor = useCallback((world: Point) => {
    const created = createText(world)
    const next: EditingState = {
      id: created.id,
      value: '',
      box: { x: created.x, y: created.y, w: created.w, h: created.h },
      existing: false,
      elementType: 'text',
      style: created.style,
    }
    editingRef.current = next
    setEditing(next)
  }, [])

  // Track the container size so the canvas (and grid) follows the viewport.
  useEffect(() => {
    const container = canvasRef.current?.parentElement
    if (!container || typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect) {
        setSize({ width: Math.round(rect.width), height: Math.round(rect.height) })
      }
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  // Redraw whenever the camera, viewport size, elements or draft change.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || size.width === 0 || size.height === 0) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(size.width * dpr)
    canvas.height = Math.round(size.height * dpr)
    canvas.style.width = `${size.width}px`
    canvas.style.height = `${size.height}px`

    const view: Scene = draft ? { elements: [...elements, draft] } : { elements }
    render(ctx, view, camera, size.width, size.height, dpr)
  }, [camera, size, elements, draft])

  // Cursor for the active tool (pan drags override it with 'grabbing').
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || panningRef.current) return
    canvas.style.cursor = cursorFor(toolState)
  }, [toolState])

  // Camera, drawing and text input handling.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const setDraft = (next: Element | null) => {
      draftRef.current = next
      setDraftState(next)
    }

    const addElement = (element: Element) => {
      const next = [...elementsRef.current, element]
      elementsRef.current = next
      setElements(next)
      onElementsChange?.(next)
    }

    const worldPointFromEvent = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      return screenToWorld(
        { x: event.clientX - rect.left, y: event.clientY - rect.top },
        camera,
      )
    }

    // Double-click a shape to edit its label, or empty canvas to add text.
    const onDoubleClick = (event: MouseEvent) => {
      if (toolState.active !== 'select' || toolState.spacePan) return
      const world = worldPointFromEvent(event)
      const hit = elementAtPoint({ elements: elementsRef.current }, world)
      if (!hit) {
        openTextEditor(world)
        return
      }
      const next: EditingState = {
        id: hit.id,
        value: hit.text ?? '',
        box: { x: hit.x, y: hit.y, w: hit.w, h: hit.h },
        existing: true,
        elementType: hit.type,
        style: hit.style,
      }
      editingRef.current = next
      setEditing(next)
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget()) return

      if (event.code === 'Space') {
        event.preventDefault()
        dispatchTool({ type: 'space', pressed: true })
        return
      }
      if (event.code === 'Escape') {
        dispatchTool({ type: 'escape' })
        return
      }
      if (TOOL_HOTKEYS[event.code]) {
        event.preventDefault()
        dispatchTool({ type: 'hotkey', code: event.code })
      }
    }

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') dispatchTool({ type: 'space', pressed: false })
    }

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const point = worldPointFromEvent(event)
      if (event.ctrlKey || event.metaKey) {
        const factor = Math.exp(-event.deltaY * WHEEL_ZOOM_SPEED)
        setCamera((current) => zoomAt(current, point, factor))
      } else {
        setCamera((current) => ({
          ...current,
          x: current.x - event.deltaX,
          y: current.y - event.deltaY,
        }))
      }
    }

    const onPointerDown = (event: PointerEvent) => {
      const mode = inputMode(toolState)

      const wantsPan = event.button === 1 || (event.button === 0 && mode === 'pan')
      if (wantsPan) {
        event.preventDefault()
        panningRef.current = true
        panLastRef.current = { x: event.clientX, y: event.clientY }
        canvas.setPointerCapture(event.pointerId)
        canvas.style.cursor = 'grabbing'
        return
      }

      if (event.button !== 0) return
      const world = worldPointFromEvent(event)

      if (mode === 'text') {
        event.preventDefault()
        openTextEditor(world)
        return
      }
      if (mode !== 'draw') return

      const tool = toolState.active
      if (!isDrawingTool(tool)) return
      const draftElement = createDraft(tool, world)
      if (!draftElement) return
      event.preventDefault()
      drawingRef.current = true
      draftOriginRef.current = world
      canvas.setPointerCapture(event.pointerId)
      setDraft(draftElement)
    }

    const onPointerMove = (event: PointerEvent) => {
      if (panningRef.current) {
        const dx = event.clientX - panLastRef.current.x
        const dy = event.clientY - panLastRef.current.y
        panLastRef.current = { x: event.clientX, y: event.clientY }
        setCamera((current) => panBy(current, dx, dy))
        return
      }
      if (!drawingRef.current) return
      setDraft(
        updateDraft(draftRef.current, worldPointFromEvent(event), draftOriginRef.current),
      )
    }

    const onPointerUp = (event: PointerEvent) => {
      if (panningRef.current) {
        panningRef.current = false
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId)
        }
        canvas.style.cursor = cursorFor(toolState)
      }

      if (!drawingRef.current) return
      drawingRef.current = false
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId)
      }
      const committed = commitDraft(draftRef.current)
      setDraft(null)
      if (committed) addElement(committed)
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    canvas.addEventListener('dblclick', onDoubleClick)
    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerUp)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('dblclick', onDoubleClick)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
    }
    // `camera`/`toolState` are dependencies so world-point conversion and
    // input modes never go stale; element/draft state is reached via refs.
  }, [camera, toolState, onElementsChange, openTextEditor])

  return (
    <div className="canvas-container">
      <canvas ref={canvasRef} data-testid="canvas" />
      <Toolbar
        active={toolState.active}
        onSelect={(tool) => dispatchTool({ type: 'activate', tool })}
      />
      {editing && (
        <textarea
          data-testid="inline-editor"
          autoFocus
          aria-label="Edit text"
          value={editing.value}
          onChange={(event) => {
            const value = event.target.value
            const current = editingRef.current
            if (!current) return
            const next: EditingState =
              current.elementType === 'text'
                ? {
                    ...current,
                    value,
                    box: { ...current.box, ...measureText(value, current.style.fontSize) },
                  }
                : { ...current, value }
            editingRef.current = next
            setEditing(next)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              commitEditing()
            } else if (event.key === 'Escape') {
              event.preventDefault()
              closeEditing()
            }
          }}
          onBlur={commitEditing}
          style={{
            position: 'absolute',
            left: editing.box.x * camera.zoom + camera.x,
            top: editing.box.y * camera.zoom + camera.y,
            width: Math.max(editing.box.w * camera.zoom, 30),
            height: Math.max(
              editing.box.h * camera.zoom,
              editing.style.fontSize * camera.zoom * LINE_HEIGHT_FACTOR,
            ),
            fontSize: editing.style.fontSize * camera.zoom,
            fontFamily: editing.style.fontFamily,
            lineHeight: LINE_HEIGHT_FACTOR,
            textAlign: editing.style.textAlign,
            color: editing.style.stroke,
            background: '#ffffff',
            border: '1px solid #3b82f6',
            outline: 'none',
            resize: 'none',
            padding: 0,
            margin: 0,
            overflow: 'hidden',
            boxSizing: 'border-box',
          }}
        />
      )}
    </div>
  )
}
