import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { estAdminConnecte, estConnecte } from '../auth'
import { Layout } from './Layout'

export function RouteProtegee({
  children,
  adminRequis,
}: {
  children: ReactNode
  adminRequis?: boolean
}) {
  if (!estConnecte()) {
    return <Navigate to="/connexion" replace />
  }
  // Garde de commodite UX, pas une frontiere de securite : la veritable
  // restriction est cote backend (SecurityConfig, hasAuthority ROLE_ADMIN).
  if (adminRequis && !estAdminConnecte()) {
    return <Navigate to="/" replace />
  }
  return <Layout>{children}</Layout>
}
