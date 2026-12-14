import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Element } from '../engine/types'
import { createDefaultStyle } from '../engine/types'
import { registerShapes } from '../shapes'
import {
  EXPORT_PADDING,
  PNG_SCALE,
  contentBounds,
  downloadBlob,
  downloadDataURL,
  exportJSON,
  exportPNG,
  exportSVG,
  importJSON,
} from './export'

/** A scene exercising every element type plus styles, groups and bindings. */
function fullScene(): Element[] {
  return [
    {
      id: 'r1',
      type: 'rectangle',
      x: 0,
      y: 0,
      w: 100,
      h: 60,
      rotation: 15,
      groupId: 'g1',
      text: 'Box <label> & more',
      style: { ...createDefaultStyle(), fill: '#fee2e2', opacity: 0.5, textAlign: 'left' },
    },
    {
      id: 'e1',
      type: 'ellipse',
      x: 120,
      y: 10,
      w: 80,
      h: 40,
      rotation: 0,
      style: { ...createDefaultStyle(), stroke: '#0ea5e9' },
    },
    {
      id: 'd1',
      type: 'diamond',
      x: 40,
      y: 80,
      w: 50,
      h: 50,
      rotation: 0,
      text: 'D',
      style: createDefaultStyle(),
    },
    {
      id: 't1',
      type: 'text',
      x: 5,
      y: 200,
      w: 120,
      h: 34,
      rotation: 0,
      text: 'hello\nworld',
      style: { ...createDefaultStyle(), fontSize: 17, textAlign: 'right', strokeWidth: 3 },
    },
    {
      id: 'l1',
      type: 'line',
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      rotation: 0,
      from: { x: 0, y: 100 },
      to: { x: 50.25, y: 150 },
      style: createDefaultStyle(),
    },
    {
      id: 'a1',
      type: 'arrow',
      x: 0,
      y: 0,
      w: 0,
      h: 0,
      rotation: 0,
      from: { x: 60, y: 30 },
      to: { x: 130, y: 30 },
      fromId: 'r1',
      toId: 'e1',
      style: { ...createDefaultStyle(), strokeWidth: 4 },
    },
    {
      id: 'f1',
      type: 'freehand',
      x: 200,
      y: 200,
      w: 40,
      h: 40,
      rotation: 0,
      points: [
        { x: 200, y: 200 },
        { x: 210.5, y: 215 },
        { x: 240, y: 205 },
      ],
      style: createDefaultStyle(),
    },
    {
      id: 's1',
      type: 'symbol',
      x: 10,
      y: 60,
      w: 40,
      h: 40,
      rotation: 0,
      symbolId: 'flowchart/decision',
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24"/></svg>',
      style: createDefaultStyle(),
    },
  ]
}

/** Two unrotated boxes: bounds are exactly (0, 0, 200, 60). */
function simpleScene(): Element[] {
  return [
    {
      id: 'r1',
      type: 'rectangle',
      x: 0,
      y: 0,
      w: 100,
      h: 60,
      rotation: 0,
      style: createDefaultStyle(),
    },
    {
      id: 'e1',
      type: 'ellipse',
      x: 120,
      y: 10,
      w: 80,
      h: 40,
      rotation: 0,
      style: createDefaultStyle(),
    },
  ]
}

function mockContext() {
  return {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    setLineDash: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    drawImage: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  } as unknown as CanvasRenderingContext2D & Record<string, ReturnType<typeof vi.fn>>
}

describe('JSON round-trip', () => {
  it('exports then imports the same scene', () => {
    const scene = fullScene()
    expect(importJSON(exportJSON(scene))).toEqual(scene)
  })

  it('produces pretty-printed JSON', () => {
    expect(exportJSON([fullScene()[0]])).toContain('\n    "id": "r1"')
  })

  it('keeps connector bindings and group ids', () => {
    const imported = importJSON(exportJSON(fullScene()))
    expect(imported.find((element) => element.id === 'a1')).toMatchObject({
      fromId: 'r1',
      toId: 'e1',
    })
    expect(imported.find((element) => element.id === 'r1')?.groupId).toBe('g1')
  })

  it('round-trips an empty document', () => {
    expect(importJSON(exportJSON([]))).toEqual([])
  })
})

describe('import validation', () => {
  it('rejects unparseable JSON', () => {
    expect(() => importJSON('{not json')).toThrow('Invalid JSON')
  })

  it('rejects a document that is not a list', () => {
    expect(() => importJSON('{"elements":[]}')).toThrow('expected a JSON list of elements')
  })

  it('rejects an unknown element type', () => {
    expect(() => importJSON('[{"type":"blob","x":0,"y":0,"w":1,"h":1}]')).toThrow(
      'Element 0: unknown type "blob"',
    )
  })

  it('rejects non-finite coordinates', () => {
    expect(() => importJSON('[{"type":"rectangle","x":"a","y":0,"w":1,"h":1}]')).toThrow(
      'Element 0: x must be a finite number',
    )
  })

  it('rejects a non-object element entry', () => {
    expect(() => importJSON('[null]')).toThrow('Element 0: must be an object')
  })

  it('rejects an invalid text alignment', () => {
    expect(() =>
      importJSON('[{"type":"text","x":0,"y":0,"w":1,"h":1,"style":{"textAlign":"wide"}}]'),
    ).toThrow('textAlign must be')
  })

  it('rejects a line without endpoints', () => {
    expect(() => importJSON('[{"type":"line","x":0,"y":0,"w":1,"h":1}]')).toThrow(
      'Element 0: from must be a point {x, y}',
    )
  })

  it('rejects a symbol without SVG markup', () => {
    expect(() => importJSON('[{"type":"symbol","symbolId":"a","x":0,"y":0,"w":1,"h":1}]')).toThrow(
      'Element 0: svg must be a string',
    )
  })

  it('fills in defaults for omitted optional fields', () => {
    const [element] = importJSON('[{"type":"rectangle","x":1,"y":2,"w":3,"h":4}]')
    expect(element).toMatchObject({ rotation: 0, style: createDefaultStyle() })
    expect(typeof element.id).toBe('string')
    expect(element.id.length).toBeGreaterThan(0)
  })
})

describe('contentBounds', () => {
  it('is empty for an empty scene', () => {
    expect(contentBounds([])).toEqual({ x: 0, y: 0, w: 0, h: 0 })
  })

  it('unions the element boxes when nothing is rotated', () => {
    const scene = fullScene()
    const unrotated = [scene[1], scene[2], scene[3], scene[6]] // ellipse, diamond, text, freehand
    expect(contentBounds(unrotated)).toEqual({ x: 5, y: 10, w: 235, h: 230 })
  })

  it('expands for rotation', () => {
    const rect: Element = {
      id: 'r',
      type: 'rectangle',
      x: 0,
      y: 0,
      w: 100,
      h: 60,
      rotation: 90,
      style: createDefaultStyle(),
    }
    // A quarter turn swaps w/h around the same center (50, 30).
    const bounds = contentBounds([rect])
    expect(bounds.x).toBeCloseTo(20, 5)
    expect(bounds.y).toBeCloseTo(-20, 5)
    expect(bounds.w).toBeCloseTo(60, 5)
    expect(bounds.h).toBeCloseTo(100, 5)
  })
})

describe('exportSVG', () => {
  it('sizes the document to the padded bounds', () => {
    const svg = exportSVG(simpleScene())
    expect(svg).toContain(
      `viewBox="${-EXPORT_PADDING} ${-EXPORT_PADDING} ${200 + EXPORT_PADDING * 2} ${
        60 + EXPORT_PADDING * 2
      }"`,
    )
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"')
    expect(svg.trimEnd().endsWith('</svg>')).toBe(true)
  })

  it('paints a white background inside the bounds', () => {
    const svg = exportSVG(simpleScene())
    expect(svg).toContain(
      `<rect x="${-EXPORT_PADDING}" y="${-EXPORT_PADDING}"` +
        ` width="${200 + EXPORT_PADDING * 2}" height="${60 + EXPORT_PADDING * 2}" fill="#ffffff"/>`,
    )
  })

  it('emits markup for every shape kind', () => {
    const svg = exportSVG(fullScene())
    expect(svg).toContain('<rect x="0" y="0"')
    expect(svg).toContain('<ellipse ')
    expect(svg).toContain('<polygon points=') // diamond
    expect(svg).toContain('<line x1="0" y1="100" x2="50.25" y2="150"')
    expect(svg).toContain('<polyline points=') // freehand and arrow head
    expect(svg).toContain('<text font-family=')
  })

  it('renders multi-line text as tspans', () => {
    const svg = exportSVG([fullScene()[3]])
    expect(svg).toContain('>hello</tspan>')
    expect(svg).toContain('>world</tspan>')
    expect(svg).toContain('text-anchor="end"') // textAlign: right
  })

  it('wraps rotated and translucent elements', () => {
    const svg = exportSVG(fullScene())
    expect(svg).toContain('transform="rotate(15 50 30)"')
    expect(svg).toContain('opacity="0.5"')
    // Elements needing no wrapper are emitted bare.
    expect(svg).toContain('<ellipse cx="160" cy="30"')
  })

  it('nests symbol SVG markup inside the element box', () => {
    const svg = exportSVG(fullScene())
    expect(svg).toContain('<svg x="10" y="60" width="40" height="40"')
    expect(svg).toContain('viewBox="0 0 24 24"')
  })

  const entity = (name: string) => String.fromCharCode(38) + name + ';'

  it('escapes XML-significant text', () => {
    const svg = exportSVG(fullScene())
    expect(svg).toContain(`Box ${entity('lt')}label${entity('gt')} ${entity('amp')} more`)
    expect(svg).not.toContain('<label>')
    expect(svg).not.toContain(' & more')
  })
})

describe('exportPNG', () => {
  const original = {
    getContext: Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext'),
    toDataURL: Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'toDataURL'),
  }

  function stubCanvas(ctx: CanvasRenderingContext2D | null) {
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: () => ctx,
    })
    Object.defineProperty(HTMLCanvasElement.prototype, 'toDataURL', {
      configurable: true,
      value: () => 'data:image/png;base64,AAA',
    })
  }

  afterEach(() => {
    for (const [key, descriptor] of Object.entries(original)) {
      if (descriptor) {
        Object.defineProperty(HTMLCanvasElement.prototype, key, descriptor)
      } else {
        delete (HTMLCanvasElement.prototype as unknown as Record<string, unknown>)[key]
      }
    }
    vi.restoreAllMocks()
  })

  it('renders at PNG_SCALE with the padded origin at (0, 0)', () => {
    registerShapes()
    const ctx = mockContext()
    stubCanvas(ctx)

    expect(exportPNG(simpleScene())).toBe('data:image/png;base64,AAA')

    // 232 x 92 padded world units at 2x.
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 464, 184)
    expect(ctx.setTransform).toHaveBeenCalledWith(PNG_SCALE, 0, 0, PNG_SCALE, 32, 32)
    expect(ctx.ellipse).toHaveBeenCalled() // the scene really got drawn
    expect(ctx.restore).toHaveBeenCalledTimes(2)
  })

  it('throws when no 2D context is available', () => {
    stubCanvas(null)
    expect(() => exportPNG(fullScene())).toThrow('no 2D canvas context')
  })
})

describe('downloads', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    const urlCompat = URL as unknown as Record<string, unknown>
    delete urlCompat.createObjectURL
    delete urlCompat.revokeObjectURL
  })

  it('downloadBlob creates an object URL, clicks once and revokes it', () => {
    const created: HTMLAnchorElement[] = []
    const createElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const element = createElement(tag)
      if (tag === 'a') created.push(element as HTMLAnchorElement)
      return element
    }) as typeof document.createElement)
    const create = vi.fn(() => 'blob:mock-url')
    const revoke = vi.fn()
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    downloadBlob('scene.json', new Blob(['[]'], { type: 'application/json' }))

    expect(create).toHaveBeenCalledTimes(1)
    expect(created).toHaveLength(1)
    expect(created[0].download).toBe('scene.json')
    expect(created[0].href).toBe('blob:mock-url')
    expect(revoke).toHaveBeenCalledWith('blob:mock-url')
  })

  it('downloadDataURL clicks a hidden anchor with the data URL', () => {
    const created: HTMLAnchorElement[] = []
    const createElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const element = createElement(tag)
      if (tag === 'a') created.push(element as HTMLAnchorElement)
      return element
    }) as typeof document.createElement)
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    downloadDataURL('scene.png', 'data:image/png;base64,BBB')

    expect(created).toHaveLength(1)
    expect(created[0].download).toBe('scene.png')
    expect(created[0].href).toBe('data:image/png;base64,BBB')
  })
})
