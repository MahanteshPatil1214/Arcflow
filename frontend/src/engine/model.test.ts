import { describe, expect, it } from 'vitest'
import { createId } from './id'
import { createDefaultStyle, ELEMENT_TYPES, type Scene } from './types'

const EXPECTED_TYPES = [
  'arrow',
  'diamond',
  'ellipse',
  'freehand',
  'line',
  'rectangle',
  'symbol',
  'text',
]

describe('document model', () => {
  it('covers every element type', () => {
    expect([...ELEMENT_TYPES].sort()).toEqual(EXPECTED_TYPES)
  })

  it('serialises to plain JSON and back unchanged', () => {
    const scene: Scene = {
      elements: [
        {
          id: createId(),
          type: 'rectangle',
          x: 0,
          y: 0,
          w: 100,
          h: 60,
          rotation: 0,
          style: createDefaultStyle(),
          text: 'Box',
        },
        {
          id: createId(),
          type: 'arrow',
          x: 0,
          y: 0,
          w: 0,
          h: 0,
          rotation: 0,
          style: createDefaultStyle(),
          from: { x: 10, y: 20 },
          to: { x: 200, y: 140 },
        },
        {
          id: createId(),
          type: 'freehand',
          x: 0,
          y: 0,
          w: 50,
          h: 50,
          rotation: 0,
          style: createDefaultStyle(),
          points: [
            { x: 0, y: 0 },
            { x: 25, y: 40 },
            { x: 50, y: 50 },
          ],
        },
        {
          id: createId(),
          type: 'text',
          x: 10,
          y: 10,
          w: 120,
          h: 30,
          rotation: 0,
          style: createDefaultStyle(),
          text: 'Hello',
        },
        {
          id: createId(),
          type: 'symbol',
          x: 0,
          y: 0,
          w: 80,
          h: 80,
          rotation: 0,
          style: createDefaultStyle(),
          symbolId: 'flowchart/process',
          svg: '<svg viewBox="0 0 24 24"><rect width="24" height="24"/></svg>',
        },
      ],
    }

    const roundTripped: Scene = JSON.parse(JSON.stringify(scene))
    expect(roundTripped).toEqual(scene)
  })

  it('creates a fresh default style for every element', () => {
    const a = createDefaultStyle()
    const b = createDefaultStyle()
    expect(a).not.toBe(b)
    a.stroke = 'red'
    expect(b.stroke).not.toBe('red')
  })
})
