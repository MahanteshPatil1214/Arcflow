import { afterEach, describe, expect, it, vi } from 'vitest'
import { collabUrl } from './url'

describe('collabUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('points at the project socket with the token', () => {
    expect(collabUrl('p1', 'jwt-token')).toBe('ws://localhost:8001/ws/projects/p1?token=jwt-token')
  })

  it('escapes the project id and the token', () => {
    expect(collabUrl('p/1', 'a b&c')).toBe('ws://localhost:8001/ws/projects/p%2F1?token=a%20b%26c')
  })

  it('upgrades an https origin to wss', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.example.com')
    vi.resetModules()
    const { collabUrl: fresh } = await import('./url')

    expect(fresh('p1', 'jwt')).toBe('wss://api.example.com/ws/projects/p1?token=jwt')
  })
})
