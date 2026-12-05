import { describe, expect, it } from 'vitest'
import { createId } from './id'

describe('createId', () => {
  it('returns a non-empty string', () => {
    const id = createId()
    expect(typeof id).toBe('string')
    expect(id.length).toBeGreaterThan(0)
  })

  it('never repeats across a large number of calls', () => {
    const ids = new Set(Array.from({ length: 2000 }, () => createId()))
    expect(ids.size).toBe(2000)
  })
})
