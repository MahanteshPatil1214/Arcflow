import * as Y from 'yjs'
import { describe, expect, it } from 'vitest'
import type { Element } from '../engine/types'
import { readScene, sameScene, writeScene } from './scene'

function rect(id: string, x = 0): Element {
  return {
    id,
    type: 'rectangle',
    x,
    y: 0,
    w: 120,
    h: 60,
    rotation: 0,
    text: id,
    style: {
      stroke: '#0f172a',
      fill: '#ffffff',
      strokeWidth: 2,
      opacity: 1,
      fontFamily: 'system-ui',
      fontSize: 16,
      textAlign: 'center',
    },
  }
}

/** Exchange everything each document is missing — two browsers syncing. */
function exchange(a: Y.Doc, b: Y.Doc): void {
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a, Y.encodeStateVector(b)))
  Y.applyUpdate(a, Y.encodeStateAsUpdate(b, Y.encodeStateVector(a)))
}

function ids(doc: Y.Doc): string[] {
  return readScene(doc)
    .map((element) => element.id)
    .sort()
}

describe('scene document', () => {
  it('round-trips a scene through write and read', () => {
    const doc = new Y.Doc()
    const scene = [rect('a'), rect('b', 40)]

    writeScene(doc, scene)

    expect(readScene(doc)).toEqual(scene)
  })

  it('writes nothing when the scene has not actually changed', () => {
    const doc = new Y.Doc()
    writeScene(doc, [rect('a')])
    let updates = 0
    doc.on('update', () => {
      updates += 1
    })

    writeScene(doc, [rect('a')])

    expect(updates).toBe(0)
  })

  it('removes elements that left the scene', () => {
    const doc = new Y.Doc()
    writeScene(doc, [rect('a'), rect('b')])

    writeScene(doc, [rect('a')])

    expect(ids(doc)).toEqual(['a'])
  })

  it('propagates a z-order change', () => {
    const doc = new Y.Doc()
    writeScene(doc, [rect('a'), rect('b')])

    writeScene(doc, [rect('b'), rect('a')])

    expect(readScene(doc).map((element) => element.id)).toEqual(['b', 'a'])
  })

  it('keeps concurrent adds from two documents', () => {
    const left = new Y.Doc()
    const right = new Y.Doc()
    writeScene(left, [rect('shared')])
    writeScene(right, [rect('shared')])
    exchange(left, right)

    writeScene(left, [rect('shared'), rect('from-left')])
    writeScene(right, [rect('shared'), rect('from-right')])
    exchange(left, right)

    expect(ids(left)).toEqual(['from-left', 'from-right', 'shared'])
    expect(ids(right)).toEqual(ids(left))
  })

  it('keeps concurrent edits to different elements', () => {
    const left = new Y.Doc()
    const right = new Y.Doc()
    writeScene(left, [rect('one'), rect('two')])
    writeScene(right, [rect('one'), rect('two')])
    exchange(left, right)

    writeScene(left, [rect('one', 50), rect('two')])
    writeScene(right, [rect('one'), rect('two', 90)])
    exchange(left, right)

    for (const doc of [left, right]) {
      const scene = readScene(doc)
      expect(scene.find((element) => element.id === 'one')?.x).toBe(50)
      expect(scene.find((element) => element.id === 'two')?.x).toBe(90)
    }
  })

  it('deletes only what one side deleted', () => {
    const left = new Y.Doc()
    const right = new Y.Doc()
    writeScene(left, [rect('keep'), rect('drop')])
    writeScene(right, [rect('keep'), rect('drop')])
    exchange(left, right)

    writeScene(left, [rect('keep')])
    exchange(left, right)

    expect(ids(right)).toEqual(['keep'])
    expect(ids(left)).toEqual(['keep'])
  })

  it('de-duplicates ids after both sides seeded the same scene', () => {
    const left = new Y.Doc()
    const right = new Y.Doc()
    writeScene(left, [rect('a'), rect('b')])
    writeScene(right, [rect('a'), rect('b')]) // built independently
    exchange(left, right)

    expect(readScene(left)).toHaveLength(2)
    expect(readScene(right)).toHaveLength(2)
    expect(ids(left)).toEqual(['a', 'b'])
  })

  it('never lets the document and the canvas share objects', () => {
    const doc = new Y.Doc()
    const element = rect('a')
    writeScene(doc, [element])

    element.x = 999 // an in-place canvas mutation must not touch the doc
    expect(readScene(doc)[0].x).toBe(0)

    const read = readScene(doc)
    read[0].x = 1234 // nor may mutating what was read
    expect(readScene(doc)[0].x).toBe(0)
  })

  it('compares scenes by content and order', () => {
    expect(sameScene([rect('a')], [rect('a')])).toBe(true)
    expect(sameScene([rect('a')], [rect('a', 5)])).toBe(false)
    expect(sameScene([rect('a'), rect('b')], [rect('b'), rect('a')])).toBe(false)
    expect(sameScene([rect('a')], [])).toBe(false)
  })
})
