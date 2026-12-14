import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { currentUser, type HomeloRole } from '../lib/session'
import { dashboardPathForRole } from '../lib/dashboardRoutes'

export function RoleGuard({ role, children }: { role: HomeloRole; children: ReactNode }) {
  const user = currentUser()
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to={dashboardPathForRole(user.role)} replace />
  return children
}
