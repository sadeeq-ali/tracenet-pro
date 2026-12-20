const apiBase = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')
export const apiAssetUrl = (url: string) => url.startsWith('/api/') ? `${apiBase}${url.slice(4)}` : url

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${apiBase}${path}`, {
      ...options,
      credentials: 'include', // The browser sends the HttpOnly cookie; JS never reads it.
      headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), 'X-Requested-With': 'TRACENET', ...options.headers },
      signal: options.signal || AbortSignal.timeout(options.body instanceof FormData ? 120000 : 15000),
    })
  } catch {
    throw new ApiError('Unable to reach the server. Please try again.', 0)
  }
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && !['/auth/login', '/auth/register', '/auth/me'].includes(path)) {
      window.dispatchEvent(new Event('tracenet:unauthorized'))
    }
    throw new ApiError(data?.error?.message || 'The request could not be completed.', response.status)
  }
  if (!data) throw new ApiError('The server returned an unexpected response.', response.status)
  return data as T
}
