import { parseFamily, type Family } from './model'

const KEY = 'family-tree'
const API = '/api/family'

export type SaveResult = 'ok' | 'conflict' | 'failed'

// Lazy, so the family data is a separate file that only the built site loads.
const bundled = import.meta.glob<{ default: unknown }>('../data/family*.json')

/** Version of data/family.json this page is based on. */
let revision = ''
let queue: Promise<unknown> = Promise.resolve()

/** The dev server uses data/family.json; the built site has no server, so edits stay in the browser. */
export async function loadFamily(): Promise<Family> {
  if (import.meta.env.DEV) {
    const res = await fetch(API)
    if (!res.ok) throw new Error(`Loading failed: ${res.status}`)
    revision = res.headers.get('X-Revision') ?? ''
    return parseFamily(await res.json())
  }
  try {
    const saved = localStorage.getItem(KEY)
    if (saved) return parseFamily(JSON.parse(saved))
  } catch (e) {
    console.error('Could not read the saved tree, using the starting data', e)
  }
  const load = bundled['../data/family.json'] ?? bundled['../data/family.example.json']
  return parseFamily((await load()).default)
}

async function put(family: Family): Promise<SaveResult> {
  try {
    const res = await fetch(API, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Revision': revision },
      body: JSON.stringify(family),
    })
    if (res.status === 409) return 'conflict'
    if (!res.ok) return 'failed'
    revision = res.headers.get('X-Revision') ?? ''
    return 'ok'
  } catch {
    return 'failed'
  }
}

export function saveFamily(family: Family): Promise<SaveResult> {
  if (import.meta.env.DEV) {
    // One at a time: each save needs the revision returned by the one before.
    const result = queue.then(() => put(family))
    queue = result
    return result
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(family))
    return Promise.resolve('ok')
  } catch {
    return Promise.resolve('failed')
  }
}

export const downloadFamily = (family: Family) =>
  download(new Blob([JSON.stringify(family, null, 2)], { type: 'application/json' }), 'family.json')

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url))
}
