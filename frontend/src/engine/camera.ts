import type { Point } from './types'

/**
 * Camera: maps between scene (world) coordinates and screen coordinates.
 *
 *     screen = world * zoom + (x, y)
 *     world  = (screen - (x, y)) / zoom
 */
export interface Camera {
  /** Screen-space translation of the scene, in CSS pixels. */
  x: number
  y: number
  /** Scale factor. */
  zoom: number
}

export const MIN_ZOOM = 0.05
export const MAX_ZOOM = 8

export const initialCamera: Camera = { x: 0, y: 0, zoom: 1 }

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
}

export function screenToWorld(screen: Point, camera: Camera): Point {
  return {
    x: (screen.x - camera.x) / camera.zoom,
    y: (screen.y - camera.y) / camera.zoom,
  }
}

export function worldToScreen(world: Point, camera: Camera): Point {
  return {
    x: world.x * camera.zoom + camera.x,
    y: world.y * camera.zoom + camera.y,
  }
}

/** Translate the scene by a screen-space delta (as when dragging). */
export function panBy(camera: Camera, dx: number, dy: number): Camera {
  return { ...camera, x: camera.x + dx, y: camera.y + dy }
}

/** Zoom by `factor`, keeping the scene point under `screenPoint` fixed. */
export function zoomAt(camera: Camera, screenPoint: Point, factor: number): Camera {
  const zoom = clampZoom(camera.zoom * factor)
  const ratio = zoom / camera.zoom
  return {
    zoom,
    x: screenPoint.x - (screenPoint.x - camera.x) * ratio,
    y: screenPoint.y - (screenPoint.y - camera.y) * ratio,
  }
}
