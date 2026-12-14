import { authHeaders, currentUser } from './session'
import { apiFetch as fetch } from './api'

let cachedUserId = ''
let cachedKeys: Set<string> | null = null
let loadingFavorites: Promise<Set<string>> | null = null

export async function getSavedPropertyKeys() {
  const user = currentUser()
  if (!user || user.role !== 'TENANT') return new Set<string>()
  if (cachedUserId !== user.id) {
    cachedUserId = user.id
    cachedKeys = null
    loadingFavorites = null
  }
  if (cachedKeys) return new Set(cachedKeys)
  if (!loadingFavorites) {
    loadingFavorites = fetch('/api/my/favorites', { headers: authHeaders() })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error ?? 'Could not load saved homes')
        cachedKeys = new Set<string>(data.map((favorite: { property_key: string }) => favorite.property_key))
        return new Set(cachedKeys)
      })
      .catch((error: unknown) => {
        loadingFavorites = null
        throw error
      })
  }
  return loadingFavorites
}

export async function updateSavedProperty(key: string, saved: boolean) {
  const user = currentUser()
  if (!user || user.role !== 'TENANT') throw new Error('TENANT_ACCOUNT_REQUIRED')
  const keys = await getSavedPropertyKeys()
  const response = await fetch(`/api/my/favorites${saved ? '' : `/${encodeURIComponent(key)}`}`, {
    method: saved ? 'POST' : 'DELETE',
    headers: authHeaders(),
    ...(saved ? { body: JSON.stringify({ propertyKey: key }) } : {}),
  })
  if (!response.ok) {
    const data = await response.json()
    throw new Error(data.error ?? 'Could not update saved homes')
  }
  if (saved) keys.add(key)
  else keys.delete(key)
  cachedKeys = keys
  return keys
}

export function cacheSavedPropertyKeys(keys: Iterable<string>) {
  const user = currentUser()
  cachedUserId = user?.id ?? ''
  cachedKeys = new Set(keys)
  loadingFavorites = null
}
