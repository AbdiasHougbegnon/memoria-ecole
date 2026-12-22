import type { AuthResponse } from './types'

const CLE_TOKEN = 'memoria_token'
const CLE_EMAIL = 'memoria_email'
const CLE_UTILISATEUR_ID = 'memoria_utilisateur_id'
// Ecrite par les versions qui proposaient aussi le module Entreprise (retire).
const CLE_MODULE_OBSOLETE = 'memoria_module'
const CLE_ADMIN = 'memoria_admin'

export function enregistrerSession(auth: AuthResponse): void {
  localStorage.setItem(CLE_TOKEN, auth.token)
  localStorage.setItem(CLE_EMAIL, auth.email)
  localStorage.setItem(CLE_UTILISATEUR_ID, auth.utilisateurId)
  localStorage.removeItem(CLE_MODULE_OBSOLETE)
  localStorage.setItem(CLE_ADMIN, String(auth.admin))
}

export function obtenirToken(): string | null {
  return localStorage.getItem(CLE_TOKEN)
}

export function obtenirEmailConnecte(): string | null {
  return localStorage.getItem(CLE_EMAIL)
}

export function obtenirUtilisateurIdConnecte(): string | null {
  return localStorage.getItem(CLE_UTILISATEUR_ID)
}

export function estAdminConnecte(): boolean {
  return localStorage.getItem(CLE_ADMIN) === 'true'
}

export function estConnecte(): boolean {
  // Un jeton emis pour l'ancien module Entreprise n'est plus accepte par le
  // backend : une reconnexion suffit, le compte est devenu un compte Ecole.
  if (localStorage.getItem(CLE_MODULE_OBSOLETE) === 'ENTREPRISE') {
    deconnecter()
  }
  return obtenirToken() !== null
}

export function deconnecter(): void {
  localStorage.removeItem(CLE_TOKEN)
  localStorage.removeItem(CLE_EMAIL)
  localStorage.removeItem(CLE_UTILISATEUR_ID)
  localStorage.removeItem(CLE_MODULE_OBSOLETE)
  localStorage.removeItem(CLE_ADMIN)
}
