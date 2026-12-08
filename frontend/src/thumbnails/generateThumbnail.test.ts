import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Element } from '../engine/types'
import { THUMBNAIL_MAX_EDGE, generateThumbnail } from './generateThumbnail'

const ELEMENTS = [
  { id: 'e1', type: 'rectangle', x: 0, y: 0, w: 100, h: 50, rotation: 0, style: { opacity: 1 } },
] as unknown as Element[]

/** A permissive 2D context stand-in (jsdom has no canvas implementation). */
function fakeContext() {
  return new Proxy(
    {},
    {
      get: (_target, property) => {
        if (property === 'measureText') return () => ({ width: 0 })
        if (property === 'canvas') return null
        return () => undefined
      },
      set: () => true,
    },
  )
}

function stubCanvas({ context, dataUrl }: { context: unknown; dataUrl?: string }) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
    dataUrl ?? 'data:image/png;base64,THUMB',
  )
}

describe('generateThumbnail', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders the scene to a PNG data URL', () => {
    stubCanvas({ context: fakeContext() })

    const thumbnail = generateThumbnail(ELEMENTS)

    expect(thumbnail).toBe('data:image/png;base64,THUMB')
  })

  it('caps the longest edge of the bitmap', () => {
    const sizes: { width?: number; height?: number } = {}
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      sizes.width = this.width
      sizes.height = this.height
      return fakeContext() as never
    })
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,X')

    // A 6000x1000 diagram must shrink to the thumbnail budget.
    const huge = [
      { id: 'e1', type: 'rectangle', x: 0, y: 0, w: 6000, h: 1000, style: { opacity: 1 } },
    ] as unknown as Element[]
    generateThumbnail(huge)

    expect(Math.max(sizes.width ?? 0, sizes.height ?? 0)).toBeLessThanOrEqual(THUMBNAIL_MAX_EDGE)
  })

  it('returns null for an empty scene', () => {
    expect(generateThumbnail([])).toBeNull()
  })

  it('returns null when no canvas context is available', () => {
    stubCanvas({ context: null })

    expect(generateThumbnail(ELEMENTS)).toBeNull()
  })

  it('returns null when rendering fails', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      throw new Error('canvas exploded')
    })

    expect(generateThumbnail(ELEMENTS)).toBeNull()
  })
})
