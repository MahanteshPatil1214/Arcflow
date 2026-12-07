import type { Element, Point } from '../engine/types'

/**
 * Snap-to-grid helpers (Phase 2.6). Snapping applies to drawing points
 * and move deltas; resize/rotate stay free-form.
 */

/** Grid spacing in world units (matches the visual grid). */
export const GRID_SIZE = 10

/** Round a coordinate to the nearest grid line. */
export function snapValue(value: number, grid: number = GRID_SIZE): number {
  return Math.round(value / grid) * grid
}

/** Round both coordinates of a point to the nearest grid line. */
export function snapPoint(point: Point, grid: number = GRID_SIZE): Point {
  return { x: snapValue(point.x, grid), y: snapValue(point.y, grid) }
}

/**
 * Move delta adjusted so the first moved element lands on the grid;
 * relative offsets between moved elements stay intact.
 */
export function snapMoveDelta(
  primary: Element | undefined,
  delta: Point,
  grid: number = GRID_SIZE,
): Point {
  if (!primary) return delta
  return {
    x: snapValue(primary.x + delta.x, grid) - primary.x,
    y: snapValue(primary.y + delta.y, grid) - primary.y,
  }
}
