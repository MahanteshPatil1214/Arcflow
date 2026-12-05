import { useEffect, useRef, useState } from 'react'
import { registerShapes } from '../shapes'
import { type Camera, initialCamera, panBy, zoomAt } from './camera'
import { demoScene } from './demoScene'
import { render } from './renderer'
import type { Scene } from './types'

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
  /** Elements to render; defaults to the Phase 1 demo scene. */
  scene?: Scene
}

/**
 * The infinite canvas viewport: dot grid background with camera controls.
 *
 * - Wheel: pan (two-finger scroll / trackpad)
 * - Ctrl/Cmd + wheel (or trackpad pinch): zoom at the cursor
 * - Space + drag, or middle-button drag: pan
 */
export default function Canvas({ scene = demoScene }: CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const spacePressed = useRef(false)
  const [camera, setCamera] = useState<Camera>(initialCamera)
  const [size, setSize] = useState({ width: 0, height: 0 })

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

  // Redraw whenever the camera, viewport size or scene changes.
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

    render(ctx, scene, camera, size.width, size.height, dpr)
  }, [camera, size, scene])

  // Camera input handling.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || isTypingTarget()) return
      event.preventDefault()
      if (!spacePressed.current) {
        spacePressed.current = true
        canvas.style.cursor = 'grab'
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return
      spacePressed.current = false
      if (canvas.style.cursor !== 'grabbing') canvas.style.cursor = ''
    }
    const onWindowBlur = () => {
      spacePressed.current = false
      if (canvas.style.cursor !== 'grabbing') canvas.style.cursor = ''
    }

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = canvas.getBoundingClientRect()
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top }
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
      if (!wantsPan) return
      event.preventDefault()
      panning = true
      last = { x: event.clientX, y: event.clientY }
      canvas.setPointerCapture(event.pointerId)
      canvas.style.cursor = 'grabbing'
    }
    const onPointerMove = (event: PointerEvent) => {
      if (!panning) return
      const dx = event.clientX - last.x
      const dy = event.clientY - last.y
      last = { x: event.clientX, y: event.clientY }
      setCamera((current) => panBy(current, dx, dy))
    }
    const stopPanning = (event: PointerEvent) => {
      if (!panning) return
      panning = false
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId)
      }
      canvas.style.cursor = spacePressed.current ? 'grab' : ''
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onWindowBlur)
    canvas.addEventListener('wheel', onWheel, { passive: false })
    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', stopPanning)
    canvas.addEventListener('pointercancel', stopPanning)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onWindowBlur)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', stopPanning)
      canvas.removeEventListener('pointercancel', stopPanning)
    }
  }, [])

  return (
    <div className="canvas-container">
      <canvas ref={canvasRef} data-testid="canvas" />
    </div>
  )
}
