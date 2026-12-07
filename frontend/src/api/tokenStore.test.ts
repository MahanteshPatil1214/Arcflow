import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken, getToken, setToken } from './tokenStore'

describe('token store', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('stores and returns the token', () => {
    expect(getToken()).toBeNull()

    setToken('jwt-token')

    expect(getToken()).toBe('jwt-token')
  })

  it('clears the token', () => {
    setToken('jwt-token')

    clearToken()

    expect(getToken()).toBeNull()
  })

  it('stays quiet when storage throws', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    const removeItem = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })

    expect(() => setToken('jwt-token')).not.toThrow()
    expect(() => clearToken()).not.toThrow()
    expect(getToken()).toBeNull()

    setItem.mockRestore()
    removeItem.mockRestore()
    getItem.mockRestore()
  })
})
