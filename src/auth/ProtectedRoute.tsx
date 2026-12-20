import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from './AuthContext'

export function ProtectedRoute({ children, adminOnly = false }: { children: ReactNode; adminOnly?: boolean }) {
  const { user, status, error, refresh } = useAuth()
  if (status === 'loading') return <main className="page-content" role="status">Checking your session…</main>
  if (status === 'error') return <main className="page-content"><p role="alert">{error}</p><button className="primary-button" onClick={() => void refresh()}>Try again</button></main>
  if (!user) return <Navigate to="/login" replace />
  if (adminOnly && user.role !== 'Admin') return <Navigate to="/overview" replace />
  return children
}

export function GuestRoute({ children }: { children: ReactNode }) {
  const { user, status } = useAuth()
  if (status === 'loading') return <main className="page-content" role="status">Checking your session…</main>
  if (user) return <Navigate to={user.role === 'Admin' ? '/admin' : '/overview'} replace />
  return children
}
