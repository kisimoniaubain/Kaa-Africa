const apiBaseUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '') || '/api'

export function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const inputUrl = typeof input === 'string'
    ? input
    : input instanceof URL
      ? input.toString()
      : input.url

  if (inputUrl !== '/api' && !inputUrl.startsWith('/api/')) {
    return fetch(input, init)
  }

  return fetch(`${apiBaseUrl}${inputUrl.slice('/api'.length)}`, init)
}
