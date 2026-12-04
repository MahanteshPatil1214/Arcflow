import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('renders the infinite canvas', () => {
    // jsdom has no canvas implementation; the engine guards on a null context.
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: () => null,
      configurable: true,
    })

    const { container } = render(<App />)
    expect(container.querySelector('[data-testid="canvas"]')).not.toBeNull()
  })
})
