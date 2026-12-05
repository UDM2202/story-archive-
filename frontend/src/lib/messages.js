// These strings must match backend/app/auth.py exactly; the wallet signs them.

export const sealMessage = (wallet, sha256, nonce) =>
  `Obsidian Archive - Seal Story\nWallet: ${wallet}\nStory SHA-256: ${sha256}\nNonce: ${nonce}`

export const burnMessage = (wallet, storyId, nonce) =>
  `Obsidian Archive - Burn Story\nWallet: ${wallet}\nStory ID: ${storyId}\nNonce: ${nonce}`

// Must match backend/app/main.py story_hash()
export async function storyHash(title, body) {
  const bytes = new TextEncoder().encode(`${title}\n\n${body}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const countWords = (text) => (text.match(/\S+/g) || []).length

export function truncateWords(text, cap) {
  let count = 0
  const re = /\S+/g
  let m
  while ((m = re.exec(text))) {
    count += 1
    if (count === cap) return text.slice(0, m.index + m[0].length)
  }
  return text
}

export const shortAddr = (a) => (a ? `${a.slice(0, 4)}…${a.slice(-4)}` : '')

export const formatDate = (iso) =>
  new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
