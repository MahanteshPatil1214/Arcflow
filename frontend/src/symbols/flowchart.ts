import type { SymbolDefinition } from '../engine/types'
import type { SymbolSet } from './catalog'

/**
 * Flowchart symbols (process, decision, terminator, database, document,
 * ...) drawn on a 24x24 grid with a single stroke weight, so the whole
 * set stays visually consistent when scaled to the canvas.
 */

const BODY_FILL = '#f8fafc'
const LINE = '#475569'

const filled = `fill="${BODY_FILL}" stroke="${LINE}" stroke-width="1.5" stroke-linejoin="round"`
const outline = `fill="none" stroke="${LINE}" stroke-width="1.5" stroke-linejoin="round"`

const svg = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${body}</svg>`

const rect = (x: number, y: number, w: number, h: number, rx = 0): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" ${filled}/>`

const polygon = (points: string): string => `<polygon points="${points}" ${filled}/>`

const definition = (
  name: string,
  slug: string,
  tags: string[],
  body: string,
): SymbolDefinition => ({
  id: `flowchart/${slug}`,
  name,
  category: 'Flowchart',
  tags,
  svg: svg(body),
})

export const flowchart: SymbolSet = {
  category: 'Flowchart',
  symbols: [
    definition('Process', 'process', ['step', 'task', 'action'], rect(2, 6, 20, 12)),

    definition(
      'Decision',
      'decision',
      ['branch', 'if', 'switch', 'condition'],
      polygon('12,3 22,12 12,21 2,12'),
    ),

    definition('Terminator', 'terminator', ['start', 'end', 'begin', 'stop'], rect(2, 6, 20, 12, 6)),

    definition(
      'Database',
      'database',
      ['db', 'storage', 'table', 'data'],
      // Cylinder: body with a rounded base, capped by an ellipse.
      `<path d="M3 6v10a9 3 0 0 0 18 0V6" ${filled}/>` +
        `<ellipse cx="12" cy="6" rx="9" ry="3" ${filled}/>`,
    ),

    definition(
      'Document',
      'document',
      ['report', 'file', 'output', 'paper'],
      `<path d="M3 5h18v10c-3 3-6-3-9 0-3 3-6-3-9 0z" ${filled}/>`,
    ),

    definition(
      'Input/Output',
      'input-output',
      ['io', 'input', 'output', 'data', 'parallelogram'],
      polygon('2,17 6,7 22,7 18,17'),
    ),

    definition(
      'Preparation',
      'preparation',
      ['hexagon', 'prepare', 'filter', 'adjust'],
      polygon('6,6 18,6 22,12 18,18 6,18 2,12'),
    ),

    definition(
      'Manual Input',
      'manual-input',
      ['form', 'entry', 'keyboard', 'submit'],
      polygon('2,8 22,4 22,17 2,17'),
    ),

    definition(
      'Manual Operation',
      'manual-operation',
      ['human', 'operator', 'review'],
      polygon('4,7 20,7 17,17 7,17'),
    ),

    definition(
      'Connector',
      'connector',
      ['circle', 'link', 'jump', 'on-page'],
      `<circle cx="12" cy="12" r="7" ${filled}/>`,
    ),

    definition(
      'Off-page Connector',
      'off-page',
      ['page', 'continue', 'arrow', 'next'],
      polygon('4,4 20,4 20,14 12,21 4,14'),
    ),

    definition(
      'Loop Limit',
      'loop-limit',
      ['limit', 'loop', 'frame', 'bounds'],
      rect(3, 5, 18, 14) + `<path d="M3 9h18" ${outline}/>`,
    ),
  ],
}
