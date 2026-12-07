import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SymbolDefinition } from '../engine/types'
import { createDefaultStyle } from '../engine/types'
import {
  SYMBOL_SIZE,
  clearSymbolImages,
  createSymbol,
  setSymbolLoadListener,
  symbol,
  symbolImage,
} from './symbol'

const definition: SymbolDefinition = {
  id: 'flowchart/process',
  name: 'Process',
  category: 'Flowchart',
  tags: ['step', 'action'],
  svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect fill="#e2e8f0" x="2" y="6" width="20" height="12"/></svg>',
}

function mockContext() {
  return {
    drawImage: vi.fn(),
    strokeRect: vi.fn(),
    setLineDash: vi.fn(),
    strokeStyle: '',
    lineWidth: 1,
  } as unknown as CanvasRenderingContext2D & Record<string, ReturnType<typeof vi.fn>>
}

describe('createSymbol', () => {
  it('places a square element with the catalog metadata', () => {
    const element = createSymbol(definition, { x: 10, y: 20 })

    expect(element).toMatchObject({
      type: 'symbol',
      symbolId: 'flowchart/process',
      svg: definition.svg,
      x: 10,
      y: 20,
      w: SYMBOL_SIZE,
      h: SYMBOL_SIZE,
      rotation: 0,
    })
    expect(element.style).toEqual(createDefaultStyle())
  })

  it('gives every symbol a fresh id', () => {
    expect(createSymbol(definition, { x: 0, y: 0 }).id).not.toBe(
      createSymbol(definition, { x: 0, y: 0 }).id,
    )
  })
})

describe('symbolImage', () => {
  beforeEach(() => {
    clearSymbolImages()
  })

  afterEach(() => {
    setSymbolLoadListener(null)
    clearSymbolImages()
  })

  it('decodes the SVG into a cached data-URL image', () => {
    const image = symbolImage(definition.svg)
    expect(image).toBeTruthy()
    expect(image?.src.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true)
    // '#' must be percent-encoded or the URL would be truncated at the colour.
    expect(image?.src).toContain('%23')
    expect(symbolImage(definition.svg)).toBe(image)
    expect(symbolImage(definition.svg + '<!--other-->')).not.toBe(image)
  })

  it('notifies the listener when the image finishes loading', () => {
    const listener = vi.fn()
    setSymbolLoadListener(listener)
    const image = symbolImage(definition.svg)

    image?.onload?.(new Event('load'))
    expect(listener).toHaveBeenCalledTimes(1)

    setSymbolLoadListener(null)
    image?.onload?.(new Event('load'))
    expect(listener).toHaveBeenCalledTimes(1)
  })
})

describe('symbol shape handlers', () => {
  beforeEach(() => {
    clearSymbolImages()
  })

  afterEach(() => {
    setSymbolLoadListener(null)
    clearSymbolImages()
  })

  it('draws a dashed placeholder while the image is still decoding', () => {
    const ctx = mockContext()
    const element = createSymbol(definition, { x: 5, y: 6 })

    symbol.draw(ctx, element)

    expect(ctx.drawImage).not.toHaveBeenCalled()
    expect(ctx.setLineDash).toHaveBeenCalledWith([4, 4])
    expect(ctx.strokeRect).toHaveBeenCalledWith(5, 6, SYMBOL_SIZE, SYMBOL_SIZE)
    expect(ctx.setLineDash).toHaveBeenLastCalledWith([])
  })

  it('draws the decoded image over the element box', () => {
    const ctx = mockContext()
    const element = createSymbol(definition, { x: 5, y: 6 })
    const image = symbolImage(definition.svg)
    if (!image) throw new Error('expected a symbol image')
    Object.defineProperty(image, 'complete', { configurable: true, value: true })
    Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 64 })

    symbol.draw(ctx, element)

    expect(ctx.drawImage).toHaveBeenCalledWith(image, 5, 6, SYMBOL_SIZE, SYMBOL_SIZE)
    expect(ctx.strokeRect).not.toHaveBeenCalled()
  })

  it('hit tests against the bounding box', () => {
    const element = createSymbol(definition, { x: 0, y: 0 })
    expect(symbol.hitTest(element, { x: 10, y: 10 })).toBe(true)
    expect(symbol.hitTest(element, { x: SYMBOL_SIZE + 1, y: 10 })).toBe(false)
  })
})
