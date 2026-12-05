const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')
const TOKEN_KEY = 'oa.access'

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function getToken() {
  try {
    const raw = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null')
    if (raw && raw.expires_at * 1000 > Date.now()) return raw.token
  } catch {
    /* ignore */
  }
  return null
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
  window.dispatchEvent(new Event('oa:sealed'))
}

async function request(path, { method = 'GET', body, params } = {}) {
  const url = new URL(BASE + path, window.location.origin)
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v)
    })
  }
  const headers = { 'Content-Type': 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let res
  try {
    res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined })
  } catch {
    throw new ApiError(0, 'The Archive cannot be reached. Check your connection.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const detail = typeof data.detail === 'string' ? data.detail : 'Something went wrong in the Archive.'
    // Access token expired/invalid (as opposed to a wallet-signature 401): send back to the gate.
    if (res.status === 401 && detail.startsWith('The vault is sealed')) clearToken()
    throw new ApiError(res.status, detail)
  }
  return data
}

export const api = {
  async enter(key) {
    const data = await request('/api/access', { method: 'POST', body: { key } })
    localStorage.setItem(TOKEN_KEY, JSON.stringify(data))
    return data
  },
  config: () => request('/api/config'),
  nonce: (wallet) => request('/api/nonce', { params: { wallet } }),
  stories: (params) => request('/api/stories', { params }),
  story: (id, viewer) => request(`/api/stories/${encodeURIComponent(id)}`, { params: { viewer } }),
  seal: (payload) => request('/api/stories', { method: 'POST', body: payload }),
  burn: (id, payload) => request(`/api/stories/${encodeURIComponent(id)}/burn`, { method: 'POST', body: payload }),
  vault: (wallet) => request(`/api/vault/${encodeURIComponent(wallet)}`),
}
