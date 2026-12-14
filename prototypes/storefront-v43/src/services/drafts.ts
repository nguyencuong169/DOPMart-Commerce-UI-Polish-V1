// Per-tab drafts are intentionally separate from order history and the shared-link payload.
export type Draft = Record<string, string>
import { catalogState } from '../domain/catalog.ts'
const key = () => catalogState==='demo'?'dop-mart:checkout-drafts':'dop-mart:checkout-api-drafts'
export function readDrafts(data: string | null): Map<string, Draft> {
 const result = new Map<string, Draft>()
 try {
  for (const [owner, entry] of JSON.parse(data || '[]')) {
   if (typeof owner !== 'string' || !entry || typeof entry !== 'object') continue
   const draft: Draft = {}
   for (const field of ['name','office','note','remember']) {
    if (typeof entry[field] === 'string') draft[field] = entry[field]
   }
   result.set(owner, draft)
  }
 } catch { result.clear() }
 return result
}
export function loadDrafts(isolated: boolean) {
 try { if (!isolated) return readDrafts(sessionStorage.getItem(key())) } catch { /* private window */ }
 return new Map<string, Draft>()
}
export function storeDrafts(values: Map<string, Draft>) {
 try {
  if (values.size) sessionStorage.setItem(key(), JSON.stringify([...values]))
  else sessionStorage.removeItem(key())
 } catch { /* In-memory edits remain usable without session storage. */ }
}
