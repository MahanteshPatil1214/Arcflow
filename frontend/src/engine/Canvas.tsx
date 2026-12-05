import { useEffect, useRef, useState } from 'react'
import { registerShapes } from '../shapes'
import { screenToWorld, type Camera, initialCamera, panBy, zoomAt } from './camera'
import { demoScene } from './demoScene'
import { render } from './renderer'
import type { Element, Scene } from './types'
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

    const worldPointFromEvent = (event: PointerEvent | WheelEvent) => {
      const rect = canvas.getBoundingClientRect()
      return screenToWorld(
        { x: event.clientX - rect.left, y: event.clientY - rect.top },
        camera,
      )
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
    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerUp)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onWindowBlur)
      canvas.removeEventListener('wheel', onWheel)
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
    </div>
  )
}
