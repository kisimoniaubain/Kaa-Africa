export type HomeloRole = 'TENANT'|'LANDLORD'|'LAND_SELLER'|'PROPERTY_SELLER'|'REAL_ESTATE_AGENT'|'REAL_ESTATE_AGENCY'|'ADMIN'

export type HomeloUser = {
  id: string
  fullName: string
  email: string
  role: HomeloRole
  phone?: string | null
}

export function currentUser(): HomeloUser | null {
  try {
    const stored = localStorage.getItem('homelo.user')
    return stored ? JSON.parse(stored) as HomeloUser : null
  } catch {
    return null
  }
}

export function authHeaders() {
  return {
    'Content-Type': 'application/json',
    Authorization: 'Bearer ' + (localStorage.getItem('homelo.token') ?? ''),
  }
}

export function notifyAuthChange() {
  window.dispatchEvent(new Event('homelo-auth-change'))
}
