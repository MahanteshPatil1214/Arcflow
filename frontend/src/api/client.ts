/**
 * Thin typed client for the Arcflow API.
 *
 * Every call goes through `apiRequest`, which JSON-encodes bodies, attaches
 * the stored bearer token when asked, and turns non-2xx responses into an
 * `ApiError` carrying the backend's `detail` message for the UI to show.
 */

import { getToken } from './tokenStore'

/** Backend origin; override per environment with VITE_API_URL. */
const BASE_URL: string =
  (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8001'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export interface User {
  id: string
  email: string
  full_name: string | null
  created_at: string
}

export interface RegisterInput {
  email: string
  password: string
  full_name?: string
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Bearer token; defaults to the stored one, `null` sends none. */
  token?: string | null
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body } = options
  const token = options.token === undefined ? getToken() : options.token

  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers['Authorization'] = `Bearer ${token}`

  let response: Response
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    // fetch only rejects on network-level failures.
    throw new ApiError(0, 'Cannot reach the server')
  }

  if (!response.ok) {
    throw new ApiError(response.status, await errorDetail(response))
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** Pull the FastAPI error body (`{detail: ...}`), falling back to a status line. */
async function errorDetail(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown }
    if (typeof body.detail === 'string') return body.detail
  } catch {
    // Non-JSON error body; fall through.
  }
  return `Request failed (${response.status})`
}

export function register(input: RegisterInput): Promise<User> {
  return apiRequest<User>('/auth/register', { method: 'POST', body: input, token: null })
}

export function login(email: string, password: string): Promise<{ access_token: string }> {
  return apiRequest<{ access_token: string }>('/auth/login', {
    method: 'POST',
    body: { email, password },
    token: null,
  })
}

export function fetchMe(token?: string | null): Promise<User> {
  return apiRequest<User>('/auth/me', { token: token ?? getToken() })
}
