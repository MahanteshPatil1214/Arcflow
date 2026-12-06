import { describe, expect, it } from 'vitest'
import type { Element } from '../engine/types'
import { createDefaultStyle } from '../engine/types'
import { applyStylePatch, hasVisibleFill, isHexColor } from './style'

function rect(id: string): Element {
  return { id, type: 'rectangle', x: 0, y: 0, w: 10, h: 10, rotation: 0, style: createDefaultStyle() }
}

describe('applyStylePatch', () => {
  it('patches only the selected elements', () => {
    const elements = [rect('a'), rect('b')]
    const next = applyStylePatch(elements, ['b'], { stroke: '#ff0000' })

    expect(next[0]).toBe(elements[0])
    expect(next[1]).not.toBe(elements[1])
    expect(next[1].style.stroke).toBe('#ff0000')
    expect(next[1].style.fill).toBe(createDefaultStyle().fill) // untouched fields survive
    expect(elements[1].style.stroke).toBe(createDefaultStyle().stroke) // input never mutated
  })

  it('patches every selected element at once', () => {
    const next = applyStylePatch([rect('a'), rect('b'), rect('c')], ['a', 'c'], { strokeWidth: 8 })
    expect(next[0].style.strokeWidth).toBe(8)
    expect(next[1].style.strokeWidth).toBe(createDefaultStyle().strokeWidth)
    expect(next[2].style.strokeWidth).toBe(8)
  })

  it('returns the input for an empty patch or empty selection', () => {
    const elements = [rect('a')]
    expect(applyStylePatch(elements, ['a'], {})).toBe(elements)
    expect(applyStylePatch(elements, [], { stroke: '#000000' })).toBe(elements)
  })
})

describe('colour helpers', () => {
  it('recognises hex colours', () => {
    expect(isHexColor('#fff')).toBe(true)
    expect(isHexColor('#1e293b')).toBe(true)
    expect(isHexColor('red')).toBe(false)
    expect(isHexColor('#12345')).toBe(false)
  })

  it('knows which fills paint', () => {
    expect(hasVisibleFill('none')).toBe(false)
    expect(hasVisibleFill('')).toBe(false)
    expect(hasVisibleFill('#e2e8f0')).toBe(true)
  })
})
