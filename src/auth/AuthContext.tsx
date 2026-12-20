import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { apiRequest, ApiError } from '../lib/api'

export type AuthUser = { id: string; name: string; email: string; role: 'User' | 'Admin' }
type Registration = { name: string; email: string; password: string }
type Login = { email: string; password: string; rememberMe: boolean }
type AuthContextValue = {
  user: AuthUser | null
  status: 'loading' | 'ready' | 'error'
  error: string
  refresh: () => Promise<void>
  login: (input: Login) => Promise<AuthUser>
  register: (input: Registration) => Promise<AuthUser>
  logout: () => Promise<void>
}
const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [status, setStatus] = useState<AuthContextValue['status']>('loading')
  const [error, setError] = useState('')
  // Ignore an older session check if login/logout happened while it was in flight.
  const requestVersion = useRef(0)

  const refresh = useCallback(async () => {
    const version = ++requestVersion.current
    try {
      const data = await apiRequest<{ user: AuthUser }>('/auth/me')
      if (version !== requestVersion.current) return
      setUser(data.user)
      setStatus('ready')
      setError('')
    } catch (err) {
      if (version !== requestVersion.current) return
      setUser(null)
      const signedOut = err instanceof ApiError && err.status === 401
      setStatus(signedOut ? 'ready' : 'error')
      setError(signedOut ? '' : 'Your session could not be checked. Please try again.')
    }
  }, [])

  useEffect(() => {
    void refresh()
    const onFocus = () => { void refresh() }
    const onUnauthorized = () => {
      setUser(null)
      setStatus('ready')
    }
    window.addEventListener('focus', onFocus)
    window.addEventListener('tracenet:unauthorized', onUnauthorized)
    const timer = window.setInterval(() => { if (!document.hidden) void refresh() }, 60000)
    return () => {
      ++requestVersion.current
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('tracenet:unauthorized', onUnauthorized)
      window.clearInterval(timer)
    }
  }, [refresh])

  async function authenticate(path: string, input: Registration | Login) {
    ++requestVersion.current
    const data = await apiRequest<{ user: AuthUser }>(path, { method: 'POST', body: JSON.stringify(input) })
    ++requestVersion.current
    setUser(data.user)
    setStatus('ready')
    setError('')
    return data.user
  }

  async function logout() {
    ++requestVersion.current
    await apiRequest<void>('/auth/logout', { method: 'POST', body: '{}' })
    ++requestVersion.current
    setUser(null)
    setStatus('ready')
    setError('')
  }

  return <AuthContext.Provider value={{ user, status, error, refresh, login: (input) => authenticate('/auth/login', input), register: (input) => authenticate('/auth/register', input), logout }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
