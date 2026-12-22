import React from 'react'
import ReactDOM from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import '../app/globals.css'
import TraceNetApp from '../components/tracenet-app'
import { AuthProvider } from './auth/AuthContext'
import { ProtectedRoute, GuestRoute } from './auth/ProtectedRoute'

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {['/login', '/register'].map(path => <Route key={path} path={path} element={<GuestRoute><TraceNetApp /></GuestRoute>} />)}
          {['/overview', '/items', '/items/:id', '/items/:id/edit', '/matches', '/reports', '/claims', '/recovery', '/notifications', '/settings', '/report', '/report/lost', '/report/found'].map(path => <Route key={path} path={path} element={<ProtectedRoute><TraceNetApp /></ProtectedRoute>} />)}
          <Route path="/messages/*" element={<Navigate to="/overview" replace />} />
          <Route path="/items/details" element={<Navigate to="/items" replace />} />
          <Route path="/admin/*" element={<ProtectedRoute adminOnly><TraceNetApp /></ProtectedRoute>} />
          <Route path="*" element={<TraceNetApp />} />
        </Routes>
      </AuthProvider>
      {import.meta.env.PROD && <Analytics />}
    </BrowserRouter>
  )
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
