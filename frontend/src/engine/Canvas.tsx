import { useEffect, useRef, useState } from 'react'
import { registerShapes } from '../shapes'
import { LINE_HEIGHT_FACTOR } from '../shapes/label'
import { createText, measureText } from '../shapes/text'
import { screenToWorld, type Camera, initialCamera, panBy, zoomAt } from './camera'
import { demoScene } from './demoScene'
import { render } from './renderer'
import { elementAtPoint } from './registry'
import type { Element, ElementType, Scene, Style } from './types'
import { commitDraft, createDraft, updateDraft, type DrawingTool } from '../tools/drawing'

// Built-in shapes register themselves with the engine's shape registry.
registerShapes()

const WHEEL_ZOOM_SPEED = 0.002

/** Temporary key bindings; the tool state machine arrives in Phase 1.7. */
const TOOL_KEYS: Record<string, DrawingTool> = {
  KeyL: 'line',
  KeyA: 'arrow',
  KeyF: 'freehand',
}

function defaultCursor(tool: DrawingTool): string {
  return tool === 'select' ? '' : 'crosshair'
}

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
 * The infinite canvas viewport: dot grid background with camera controls.
 *
 * Camera:
 * - Wheel: pan (two-finger scroll / trackpad)
 * - Ctrl/Cmd + wheel (or trackpad pinch): zoom at the cursor
 * - Space + drag, or middle-button drag: pan
 *
 * Drawing (temporary bindings until the Phase 1.7 toolbar):
 * - L / A / F: line, arrow, freehand tool — drag to draw, Escape to stop
 *
 * Text:
 * - Double-click a shape to edit its label, or empty canvas to add text;
 *   Enter (or clicking away) commits, Escape discards.
 */
export default function Canvas({ scene = demoScene, onElementsChange }: CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const spacePressed = useRef(false)
  const toolRef = useRef<DrawingTool>('select')
  const drawingRef = useRef(false)
  const draftRef = useRef<Element | null>(null)
  const elementsRef = useRef<Element[]>(scene.elements)

  const [camera, setCamera] = useState<Camera>(initialCamera)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [tool, setTool] = useState<DrawingTool>('select')
  const [elements, setElements] = useState<Element[]>(scene.elements)
  const [draft, setDraftState] = useState<Element | null>(null)
  const [editing, setEditing] = useState<EditingState | null>(null)
  // The ref is the commit-time source of truth: blur can fire during
  // unmount after Escape, when the state closure is already stale.
  const editingRef = useRef<EditingState | null>(null)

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

  // Cursor for the active drawing tool (space/pan cursors override this).
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || spacePressed.current) return
    canvas.style.cursor = defaultCursor(tool)
  }, [tool])

  // Camera and drawing input handling.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const setToolState = (next: DrawingTool) => {
      toolRef.current = next
      setTool(next)
    }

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

    // Double-click a shape to edit its label, or empty canvas to start a text element.
    const onDoubleClick = (event: MouseEvent) => {
      if (toolRef.current !== 'select') return
      const world = worldPointFromEvent(event)
      const hit = elementAtPoint({ elements: elementsRef.current }, world)

      let next: EditingState
      if (hit) {
        next = {
          id: hit.id,
          value: hit.text ?? '',
          box: { x: hit.x, y: hit.y, w: hit.w, h: hit.h },
          existing: true,
          elementType: hit.type,
          style: hit.style,
        }
      } else {
        const created = createText(world)
        next = {
          id: created.id,
          value: '',
          box: { x: created.x, y: created.y, w: created.w, h: created.h },
          existing: false,
          elementType: 'text',
          style: created.style,
        }
      }
      editingRef.current = next
      setEditing(next)
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget()) return

      if (event.code === 'Space') {
        event.preventDefault()
        if (!spacePressed.current) {
          spacePressed.current = true
          canvas.style.cursor = 'grab'
        }
        return
      }

      const nextTool = TOOL_KEYS[event.code]
      if (nextTool) {
        event.preventDefault()
        setToolState(nextTool)
        return
      }
      if (event.code === 'Escape') {
        setToolState('select')
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return
      spacePressed.current = false
      if (canvas.style.cursor !== 'grabbing') canvas.style.cursor = defaultCursor(toolRef.current)
    }
    const onWindowBlur = () => {
      spacePressed.current = false
      if (canvas.style.cursor !== 'grabbing') canvas.style.cursor = defaultCursor(toolRef.current)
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

    let panning = false
    let last = { x: 0, y: 0 }

    const onPointerDown = (event: PointerEvent) => {
      const wantsPan = event.button === 1 || (event.button === 0 && spacePressed.current)
      if (wantsPan) {
        event.preventDefault()
        panning = true
        last = { x: event.clientX, y: event.clientY }
        canvas.setPointerCapture(event.pointerId)
        canvas.style.cursor = 'grabbing'
        return
      }

      if (event.button !== 0) return
      const draftElement = createDraft(toolRef.current, worldPointFromEvent(event))
      if (!draftElement) return
      event.preventDefault()
      drawingRef.current = true
      canvas.setPointerCapture(event.pointerId)
      setDraft(draftElement)
    }

    const onPointerMove = (event: PointerEvent) => {
      if (panning) {
        const dx = event.clientX - last.x
        const dy = event.clientY - last.y
        last = { x: event.clientX, y: event.clientY }
        setCamera((current) => panBy(current, dx, dy))
        return
      }
      if (!drawingRef.current) return
      setDraft(updateDraft(draftRef.current, worldPointFromEvent(event)))
    }

    const onPointerUp = (event: PointerEvent) => {
      if (panning) {
        panning = false
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId)
        }
        canvas.style.cursor = spacePressed.current ? 'grab' : defaultCursor(toolRef.current)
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
    window.addEventListener('blur', onWindowBlur)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    canvas.addEventListener('dblclick', onDoubleClick)
    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerUp)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onWindowBlur)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('dblclick', onDoubleClick)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
    }
    // `camera` is a dependency so world-point conversion never goes stale;
    // tool and element state are reached through refs.
  }, [camera, onElementsChange])

  return (
    <div className="canvas-container">
      <canvas ref={canvasRef} data-testid="canvas" />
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
