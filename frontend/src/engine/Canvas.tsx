import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { registerShapes } from '../shapes'
import { LINE_HEIGHT_FACTOR } from '../shapes/label'
import { createText, measureText } from '../shapes/text'
import { setSymbolLoadListener, SYMBOL_SIZE, createSymbol } from '../shapes/symbol'
import SymbolSidebar from '../symbols/SymbolSidebar'
import { SYMBOL_MIME, findSymbol } from '../symbols/catalog'
import FileBar from '../tools/FileBar'
import Toolbar from '../tools/Toolbar'
import StylePanel from '../tools/StylePanel'
import { applyStylePatch } from '../tools/style'
import { commitDraft, createDraft, updateDraft } from '../tools/drawing'
import {
  cursorFor,
  initialToolState,
  inputMode,
  isDrawingTool,
  toolReducer,
  TOOL_HOTKEYS,
} from '../tools/state'
import { screenToWorld, worldToScreen, type Camera, initialCamera, panBy, zoomAt } from './camera'
import { demoScene } from './demoScene'
import { render } from './renderer'
import { elementAtPoint, toLocalCoordinates } from './registry'
import type { Element, ElementType, Point, RemoteCursor, Scene, Style } from './types'
import {
  expandGroups,
  groupElements,
  idsInBox,
  moveElements,
  normalizeBox,
  selectionAfterElementClick,
  selectionAfterEmptyClick,
  unionSelection,
  ungroupElements,
} from '../tools/selection'
import type { Box } from '../tools/selection'
import { bindEndpoints, isConnector, resolveBindings } from '../tools/binding'
import { cloneElements, PASTE_OFFSET } from '../tools/clipboard'
import { snapMoveDelta, snapPoint } from '../tools/snap'
import { bringToFront, moveBackward, moveForward, sendToBack } from '../tools/zorder'
import {
  initHistory,
  pushHistory,
  redoHistory,
  undoHistory,
  type HistoryState,
  type PushOptions,
} from '../tools/history'
import {
  angleAt,
  handleAt,
  resizeElement,
  rotateElement,
  type ResizeHandleId,
} from '../tools/transform'

// Built-in shapes register themselves with the engine's shape registry.
registerShapes()

const WHEEL_ZOOM_SPEED = 0.002
/** Drag distance (world units) before a pointer-down on an element becomes a move. */
const MOVE_THRESHOLD = 2
/** Marquee boxes smaller than this count as a plain click. */
const MIN_MARQUEE = 1

/** In-progress element move: snapshot + ids, resolved on pointer up. */
interface MoveState {
  origin: Point
  snapshot: Element[]
  ids: string[]
  moved: boolean
  /** Selection restored when a press does not move (a plain click). */
  collapseTo: string[]
  /** Collapse on a click only for plain presses (not Shift). */
  collapse: boolean
}

/** In-progress marquee drag. */
interface MarqueeState {
  origin: Point
  additive: boolean
}

/** In-progress resize/rotate drag of the single-selected element. */
interface TransformState {
  kind: 'resize' | 'rotate'
  /** Element as it was when the handle was grabbed (anchor for the math). */
  snapshot: Element
  /** Resize handle, for `kind: 'resize'`. */
  handle?: ResizeHandleId
  /** Rotation centre (world) and drag start angle, for `kind: 'rotate'`. */
  center: Point
  startAngle: number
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
  /**
   * Elements pushed in from outside (Phase 7.2 collab sync): replaces the
   * current scene without recording local history or echoing back to the
   * writer. `null`/undefined means "nothing to apply".
   */
  syncedElements?: Element[] | null
  /**
   * Other browsers' pointers (Phase 7.3), in world coordinates; each one
   * is drawn as a labelled cursor that follows the camera.
   */
  cursors?: RemoteCursor[]
  /** Reports this browser's pointer in world coords, or null on leave. */
  onCursorMove?: (point: Point | null) => void
  /** Called whenever a drawn element has been committed. */
  onElementsChange?: (elements: Element[]) => void
  /** Called whenever the selection changes (also on clear). */
  onSelectionChange?: (ids: string[]) => void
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
 *
 * Selection (select tool):
 * - Click to select, Shift+click to add/remove, empty click clears
 * - Drag on empty canvas for box select (Shift keeps the old selection)
 * - Drag a selected element to move the whole selection
 * - A single selection shows resize handles (corners/edges) and a rotate
 *   handle above — drag them to transform the shape
 * - Lines/arrows drawn over a shape bind to its edge and follow it when
 *   it moves or resizes
 * - Ctrl/Cmd+Z undoes, Ctrl/Cmd+Y or Shift+Ctrl/Cmd+Z redoes
 * - Ctrl/Cmd+C/V copy/paste, Ctrl/Cmd+D duplicate, Delete/Backspace removes
 * - Ctrl/Cmd+G groups the selection, Ctrl/Cmd+Shift+G ungroups; clicking
 *   a member selects (and moves) the whole group
 * - Ctrl/Cmd+] / Ctrl/Cmd+[ shift z-order (with Shift: front / back)
 * - Ctrl/Cmd+' toggles snap-to-grid (drawing points and moves)
 */
export default function Canvas({
  scene = demoScene,
  syncedElements,
  cursors,
  onCursorMove,
  onElementsChange,
  onSelectionChange,
}: CanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef(false)
  const draftRef = useRef<Element | null>(null)
  const draftOriginRef = useRef<Point>({ x: 0, y: 0 })
  const panningRef = useRef(false)
  const panLastRef = useRef({ x: 0, y: 0 })
  const elementsRef = useRef<Element[]>(scene.elements)
  const historyRef = useRef<HistoryState>(initHistory(scene.elements))
  const clipboardRef = useRef<Element[]>([])
  const moveRef = useRef<MoveState | null>(null)
  const marqueeRef = useRef<MarqueeState | null>(null)
  const transformRef = useRef<TransformState | null>(null)
  // The ref is the commit-time source of truth: blur can fire during
  // unmount after Escape, when the state closure is already stale.
  const editingRef = useRef<EditingState | null>(null)

  const [toolState, dispatchTool] = useReducer(toolReducer, initialToolState)
  const [camera, setCamera] = useState<Camera>(initialCamera)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [elements, setElements] = useState<Element[]>(scene.elements)
  /**
   * A scene from another browser (collab sync, Phase 7.2) is adopted
   * during render — React's documented alternative to a setState-in-effect:
   * the identity guard makes it a single extra pass. It applies silently:
   * no history entry and no onElementsChange echo back to the sync layer.
   */
  const [appliedSync, setAppliedSync] = useState<Element[] | null>(null)
  if (syncedElements != null && syncedElements !== appliedSync) {
    setAppliedSync(syncedElements)
    setElements(syncedElements)
  }
  const [draft, setDraftState] = useState<Element | null>(null)
  const [editing, setEditing] = useState<EditingState | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [marquee, setMarquee] = useState<Box | null>(null)
  /** Snap-to-grid (Ctrl/Cmd+'), off by default. */
  const [snapEnabled, setSnapEnabled] = useState(false)
  /**
   * Bumped when a symbol image finishes decoding so the frame repaints
   * (symbol images load asynchronously, outside React's render cycle).
   */
  const [symbolTick, setSymbolTick] = useState(0)

  useEffect(() => {
    setSymbolLoadListener(() => setSymbolTick((tick) => tick + 1))
    return () => setSymbolLoadListener(null)
  }, [])

  // The imperative mirror of `elements` follows a synced scene too; refs
  // may only be written in effects, and a layout effect keeps the mirror
  // in step before any input event can observe the stale array.
  useLayoutEffect(() => {
    if (syncedElements) elementsRef.current = syncedElements
  }, [syncedElements])

  // Report this browser's pointer in world coordinates so peers can draw
  // it (Phase 7.3). Kept apart from the main input effect: it re-attaches
  // only when the callback or the camera changes, and the callback itself
  // is rate limited upstream in `useCollab`.
  useEffect(() => {
    if (!onCursorMove) return
    const element = canvasRef.current
    if (!element) return
    const report = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect()
      onCursorMove(
        screenToWorld({ x: event.clientX - rect.left, y: event.clientY - rect.top }, camera),
      )
    }
    const leave = () => onCursorMove(null)
    element.addEventListener('pointermove', report)
    element.addEventListener('pointerleave', leave)
    return () => {
      element.removeEventListener('pointermove', report)
      element.removeEventListener('pointerleave', leave)
    }
  }, [onCursorMove, camera])

  const closeEditing = () => {
    editingRef.current = null
    setEditing(null)
  }

  /** Record a committed element change for undo/redo (stable identity). */
  const recordHistory = useCallback((elements: Element[], options?: PushOptions) => {
    historyRef.current = pushHistory(historyRef.current, elements, options)
  }, [])

  const applyElements = (next: Element[]) => {
    const resolved = resolveBindings(next)
    elementsRef.current = resolved
    setElements(resolved)
    onElementsChange?.(resolved)
    recordHistory(resolved)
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

  // Redraw whenever the camera, viewport size, elements, draft or
  // selection overlay change.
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
    const single =
      selectedIds.length === 1
        ? elements.find((element) => element.id === selectedIds[0])
        : undefined
    render(ctx, view, camera, size.width, size.height, dpr, {
      selected: selectedIds,
      marquee,
      handles: single
        ? {
            x: single.x,
            y: single.y,
            w: single.w,
            h: single.h,
            rotation: single.rotation,
          }
        : null,
    })
  }, [camera, size, elements, draft, selectedIds, marquee, symbolTick])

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
      // A drawn connector binds to the shapes its endpoints land on.
      const bound = isConnector(element) ? bindEndpoints(element, elementsRef.current) : element
      const next = [...elementsRef.current, bound]
      elementsRef.current = next
      setElements(next)
      onElementsChange?.(next)
      recordHistory(next)
    }

    const applyElements = (next: Element[]) => {
      const resolved = resolveBindings(next)
      elementsRef.current = resolved
      setElements(resolved)
      onElementsChange?.(resolved)
      recordHistory(resolved)
    }

    const applySelection = (ids: string[]) => {
      if (
        selectedIds.length === ids.length &&
        selectedIds.every((id, index) => id === ids[index])
      ) {
        return
      }
      setSelectedIds(ids)
      onSelectionChange?.(ids)
    }

    /** Switch the document to a history state (undo/redo). */
    const applyHistoryState = (state: HistoryState) => {
      historyRef.current = state
      elementsRef.current = state.present
      setElements(state.present)
      onElementsChange?.(state.present)
      // Selections pointing at removed elements are dropped.
      const present = new Set(state.present.map((element) => element.id))
      applySelection(selectedIds.filter((id) => present.has(id)))
    }

    const undo = () => {
      const next = undoHistory(historyRef.current)
      if (next !== historyRef.current) applyHistoryState(next)
    }

    const redo = () => {
      const next = redoHistory(historyRef.current)
      if (next !== historyRef.current) applyHistoryState(next)
    }

    const copySelection = () => {
      if (selectedIds.length === 0) return
      const selected = new Set(selectedIds)
      clipboardRef.current = elementsRef.current.filter((element) => selected.has(element.id))
    }

    const pasteClipboard = () => {
      if (clipboardRef.current.length === 0) return
      const pasted = cloneElements(clipboardRef.current, { x: PASTE_OFFSET, y: PASTE_OFFSET })
      applyElements([...elementsRef.current, ...pasted])
      applySelection(pasted.map((element) => element.id))
    }

    const duplicateSelection = () => {
      if (selectedIds.length === 0) return
      const selected = new Set(selectedIds)
      const picked = elementsRef.current.filter((element) => selected.has(element.id))
      if (picked.length === 0) return
      const copies = cloneElements(picked, { x: PASTE_OFFSET, y: PASTE_OFFSET })
      applyElements([...elementsRef.current, ...copies])
      applySelection(copies.map((element) => element.id))
    }

    const deleteSelection = () => {
      if (selectedIds.length === 0) return
      const selected = new Set(selectedIds)
      const next = elementsRef.current.filter((element) => !selected.has(element.id))
      if (next.length === elementsRef.current.length) return
      // resolveBindings drops connector bindings whose target is gone.
      applyElements(next)
      applySelection([])
    }

    /** Move delta, snapped so the first moved element lands on the grid. */
    const moveDelta = (move: MoveState, world: Point): Point => {
      const delta = { x: world.x - move.origin.x, y: world.y - move.origin.y }
      if (!snapEnabled) return delta
      const primary = move.snapshot.find((element) => move.ids.includes(element.id))
      return snapMoveDelta(primary, delta)
    }

    /** Current geometry of a resize/rotate drag at the world point. */
    const computeTransformed = (state: TransformState, world: Point): Element => {
      if (state.kind === 'resize' && state.handle) {
        const local = toLocalCoordinates(state.snapshot, world)
        return resizeElement(state.snapshot, state.handle, local)
      }
      return rotateElement(state.snapshot, state.center, world, state.startAngle)
    }

    const worldPointFromEvent = (event: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      return screenToWorld({ x: event.clientX - rect.left, y: event.clientY - rect.top }, camera)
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
      applySelection([hit.id])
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

      // Editing shortcuts on Ctrl/Cmd (+Shift for the alternate form).
      if ((event.ctrlKey || event.metaKey) && !event.altKey) {
        const key = event.key.toLowerCase()
        if (key === 'z') {
          event.preventDefault()
          if (event.shiftKey) redo()
          else undo()
          return
        }
        if (key === 'y') {
          event.preventDefault()
          redo()
          return
        }
        if (key === 'c') {
          event.preventDefault()
          copySelection()
          return
        }
        if (key === 'v') {
          event.preventDefault()
          pasteClipboard()
          return
        }
        if (key === 'd') {
          event.preventDefault()
          duplicateSelection()
          return
        }
        if (key === 'g') {
          event.preventDefault()
          const next = event.shiftKey
            ? ungroupElements(elementsRef.current, selectedIds)
            : groupElements(elementsRef.current, selectedIds)
          if (next !== elementsRef.current) applyElements(next)
          return
        }
        if (event.code === 'Quote') {
          event.preventDefault()
          setSnapEnabled((enabled) => !enabled)
          return
        }
        if (event.code === 'BracketRight' || event.code === 'BracketLeft') {
          event.preventDefault()
          const up = event.code === 'BracketRight'
          const next = event.shiftKey
            ? up
              ? bringToFront(elementsRef.current, selectedIds)
              : sendToBack(elementsRef.current, selectedIds)
            : up
              ? moveForward(elementsRef.current, selectedIds)
              : moveBackward(elementsRef.current, selectedIds)
          if (next !== elementsRef.current) applyElements(next)
          return
        }
      }
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        !event.ctrlKey &&
        !event.metaKey
      ) {
        event.preventDefault()
        deleteSelection()
        return
      }

      if (event.code === 'Space') {
        event.preventDefault()
        dispatchTool({ type: 'space', pressed: true })
        return
      }
      if (event.code === 'Escape') {
        applySelection([])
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
      const raw = worldPointFromEvent(event)
      // Drawing and text placement snap to the grid when snapping is on;
      // select/pan work in raw coordinates (handles, marquee, hit tests).
      const world = snapEnabled && (mode === 'draw' || mode === 'text') ? snapPoint(raw) : raw

      if (mode === 'text') {
        event.preventDefault()
        openTextEditor(world)
        return
      }

      if (mode === 'select') {
        const additive = event.shiftKey

        // Resize/rotate handles belong to the single-selected element.
        if (selectedIds.length === 1) {
          const element = elementsRef.current.find((el) => el.id === selectedIds[0])
          if (element) {
            const box = { x: element.x, y: element.y, w: element.w, h: element.h }
            const grabbed = handleAt(box, toLocalCoordinates(element, world), camera.zoom)
            if (grabbed) {
              const center = { x: element.x + element.w / 2, y: element.y + element.h / 2 }
              transformRef.current =
                grabbed === 'rotate'
                  ? {
                      kind: 'rotate',
                      snapshot: element,
                      center,
                      startAngle: angleAt(center, world),
                    }
                  : {
                      kind: 'resize',
                      snapshot: element,
                      handle: grabbed,
                      center,
                      startAngle: 0,
                    }
              canvas.setPointerCapture(event.pointerId)
              return
            }
          }
        }

        const hit = elementAtPoint({ elements: elementsRef.current }, world)
        if (hit) {
          const targetIds = expandGroups(elementsRef.current, [hit.id])
          const nextSelection = selectionAfterElementClick(selectedIds, targetIds, additive)
          applySelection(nextSelection)
          if (additive && !nextSelection.includes(hit.id)) return // toggled off: no move
          moveRef.current = {
            origin: world,
            snapshot: elementsRef.current,
            ids: nextSelection,
            moved: false,
            collapseTo: targetIds,
            collapse: !additive,
          }
          canvas.setPointerCapture(event.pointerId)
          return
        }
        applySelection(selectionAfterEmptyClick(selectedIds, additive))
        marqueeRef.current = { origin: world, additive }
        canvas.setPointerCapture(event.pointerId)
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

      const world = worldPointFromEvent(event)

      const transform = transformRef.current
      if (transform) {
        const next = computeTransformed(transform, world)
        const updated = resolveBindings(
          elementsRef.current.map((element) =>
            element.id === transform.snapshot.id ? next : element,
          ),
        )
        elementsRef.current = updated
        setElements(updated)
        return
      }

      const move = moveRef.current
      if (move) {
        const delta = { x: world.x - move.origin.x, y: world.y - move.origin.y }
        if (Math.abs(delta.x) + Math.abs(delta.y) > MOVE_THRESHOLD) move.moved = true
        if (move.moved) {
          const next = resolveBindings(
            moveElements(move.snapshot, move.ids, moveDelta(move, world)),
          )
          elementsRef.current = next
          setElements(next)
        }
        return
      }

      if (marqueeRef.current) {
        setMarquee(normalizeBox(marqueeRef.current.origin, world))
        return
      }

      if (!drawingRef.current) return
      const drawPoint = snapEnabled ? snapPoint(world) : world
      setDraft(updateDraft(draftRef.current, drawPoint, draftOriginRef.current))
    }

    const onPointerUp = (event: PointerEvent) => {
      if (panningRef.current) {
        panningRef.current = false
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId)
        }
        canvas.style.cursor = cursorFor(toolState)
        return
      }

      const world = worldPointFromEvent(event)

      const transform = transformRef.current
      if (transform) {
        transformRef.current = null
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId)
        }
        const next = computeTransformed(transform, world)
        applyElements(
          elementsRef.current.map((element) =>
            element.id === transform.snapshot.id ? next : element,
          ),
        )
        return
      }

      const move = moveRef.current
      if (move) {
        moveRef.current = null
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId)
        }
        if (move.moved) {
          applyElements(moveElements(move.snapshot, move.ids, moveDelta(move, world)))
        } else if (move.collapse) {
          applySelection(move.collapseTo)
        }
        return
      }

      const marqueeDrag = marqueeRef.current
      if (marqueeDrag) {
        marqueeRef.current = null
        if (canvas.hasPointerCapture(event.pointerId)) {
          canvas.releasePointerCapture(event.pointerId)
        }
        setMarquee(null)
        const box = normalizeBox(marqueeDrag.origin, world)
        const picked =
          box.w >= MIN_MARQUEE || box.h >= MIN_MARQUEE
            ? expandGroups(elementsRef.current, idsInBox(elementsRef.current, box))
            : []
        applySelection(marqueeDrag.additive ? unionSelection(selectedIds, picked) : picked)
        return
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
    // `camera`/`toolState`/`selectedIds` are dependencies so world-point
    // conversion, input modes and selection rules never go stale;
    // element/draft state is reached via refs.
  }, [
    camera,
    toolState,
    selectedIds,
    snapEnabled,
    onElementsChange,
    onSelectionChange,
    openTextEditor,
    recordHistory,
  ])

  /** Apply a style patch to the current selection (style panel). */
  const patchStyle = (patch: Partial<Style>) => {
    const next = applyStylePatch(elementsRef.current, selectedIds, patch)
    if (next === elementsRef.current) return
    elementsRef.current = next
    setElements(next)
    onElementsChange?.(next)
    // Slider drags coalesce into a single undo step.
    recordHistory(next, { coalesceKey: 'style' })
  }

  const selectedElements = selectedIds.length
    ? elements.filter((element) => selectedIds.includes(element.id))
    : []

  return (
    <div className="canvas-container">
      <canvas
        ref={canvasRef}
        data-testid="canvas"
        onDragOver={(event) => {
          const types = event.dataTransfer?.types
          if (types?.includes(SYMBOL_MIME) || types?.includes('text/plain')) {
            event.preventDefault()
          }
        }}
        onDrop={(event) => {
          const transfer = event.dataTransfer
          if (!transfer) return
          const id = transfer.getData(SYMBOL_MIME) || transfer.getData('text/plain')
          const definition = findSymbol(id)
          if (!definition) return
          event.preventDefault()

          // Centre the symbol under the pointer, in world coordinates.
          const rect = event.currentTarget.getBoundingClientRect()
          const world = screenToWorld(
            { x: event.clientX - rect.left, y: event.clientY - rect.top },
            camera,
          )
          const placed = createSymbol(definition, {
            x: world.x - SYMBOL_SIZE / 2,
            y: world.y - SYMBOL_SIZE / 2,
          })
          applyElements([...elementsRef.current, placed])
          setSelectedIds([placed.id])
        }}
      />
      {/* Peers' pointers, transformed with the camera like the scene. */}
      {cursors?.map((cursor) => {
        const screen = worldToScreen(cursor, camera)
        return (
          <div
            key={cursor.id}
            className="remote-cursor"
            data-testid="remote-cursor"
            data-user={cursor.name}
            style={{ left: screen.x, top: screen.y }}
          >
            <svg width="16" height="18" viewBox="0 0 16 18" aria-hidden="true">
              <path
                d="M1 1 L1 15 L5 11.5 L7.5 17 L10 15.8 L7.5 10.5 L13 10.5 Z"
                fill={cursor.color}
                stroke="#ffffff"
                strokeWidth="1"
                strokeLinejoin="round"
              />
            </svg>
            <span className="remote-cursor-label" style={{ background: cursor.color }}>
              {cursor.name}
            </span>
          </div>
        )
      })}
      <Toolbar
        active={toolState.active}
        onSelect={(tool) => dispatchTool({ type: 'activate', tool })}
      />
      <FileBar
        elements={elements}
        onImport={(next) => {
          // A whole-document replacement: drop the selection with it.
          applyElements(next)
          setSelectedIds([])
          setMarquee(null)
        }}
      />
      <SymbolSidebar />
      <StylePanel elements={selectedElements} onPatch={patchStyle} />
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
