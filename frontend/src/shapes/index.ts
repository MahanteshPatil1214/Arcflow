import { registerShape } from '../engine/registry'
import { diamond } from './diamond'
import { ellipse } from './ellipse'
import { rectangle } from './rectangle'

/** Register every built-in shape handler with the engine registry. */
export function registerShapes(): void {
  registerShape('rectangle', rectangle)
  registerShape('ellipse', ellipse)
  registerShape('diamond', diamond)
}
