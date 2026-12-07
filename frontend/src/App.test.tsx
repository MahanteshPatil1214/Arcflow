import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App'

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(<App />)
}

describe('App', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    window.history.pushState({}, '', '/')
  })

  it('renders the infinite canvas', () => {
    // jsdom has no canvas implementation; the engine guards on a null context.
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: () => null,
      configurable: true,
    })

    const { container } = renderAt('/')
    expect(container.querySelector('[data-testid="canvas"]')).not.toBeNull()
  })

  it('shows the sign-in page on /login', async () => {
    renderAt('/login')

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
  })

  it('shows the registration page on /register', async () => {
    renderAt('/register')

    expect(await screen.findByRole('heading', { name: 'Create account' })).toBeInTheDocument()
  })

  it('offers a sign-in link from the editor when signed out', async () => {
    renderAt('/')

    const link = await screen.findByRole('link', { name: 'Sign in' })
    expect(link).toHaveAttribute('href', '/login')
  })

  it('redirects unknown routes to the editor', async () => {
    renderAt('/no/such/page')

    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
  })
})
