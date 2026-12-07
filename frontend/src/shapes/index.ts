import { registerShape } from '../engine/registry'
import { arrow } from './arrow'
import { diamond } from './diamond'
import { ellipse } from './ellipse'
import { freehand } from './freehand'
import { line } from './line'
import { rectangle } from './rectangle'
import { symbol } from './symbol'
import { text } from './text'

/** Register every built-in shape handler with the engine registry. */
export function registerShapes(): void {
  registerShape('rectangle', rectangle)
  registerShape('ellipse', ellipse)
  registerShape('diamond', diamond)
  registerShape('line', line)
  registerShape('arrow', arrow)
  registerShape('freehand', freehand)
  registerShape('text', text)
  registerShape('symbol', symbol)
}
