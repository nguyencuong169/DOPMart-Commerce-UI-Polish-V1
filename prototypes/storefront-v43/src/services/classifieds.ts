export type ClassifiedDraft = { type: string; title: string; body: string; contact: string }
export type LiveClassified = ClassifiedDraft & { id: string; own: boolean; expired: boolean; created: number; until: number; ended: boolean; version: number }
export type ClassifiedSnapshot = { entries: LiveClassified[]; mine: LiveClassified[]; hiddenCount: number }

type SessionApi = {
 token(): string | null
 account(path: string, method?: string, body?: unknown): Promise<unknown>
 expire(key: string | null): void
}

// No storage or demo fallback. Every operation is tied to the captured account.
export function createClassifiedsApi(api: SessionApi) {
 async function call<T>(session: string, path = '', method = 'GET', body?: unknown): Promise<T> {
  if (!session || session !== api.token()) throw Error('Phiên đăng nhập đã thay đổi.')
  try {
   const result = await api.account('/classifieds' + path, method, body)
   if (session !== api.token()) throw Error('Phiên đăng nhập đã thay đổi.')
   return result as T
  } catch (error) {
   if ((error as {status?: number}).status === 401) api.expire(session)
   throw error
  }
 }
 const path = (id: string) => '/' + encodeURIComponent(id)
 return {
  list: (session: string) => call<ClassifiedSnapshot>(session),
  create: (session: string, draft: ClassifiedDraft, requestId: string) => call<LiveClassified>(session, '', 'POST', { ...draft, requestId }),
  edit: (session: string, id: string, version: number, draft: ClassifiedDraft) => call(session, path(id), 'PATCH', { ...draft, version }),
  change: (session: string, id: string, version: number, action: 'finish'|'renew'|'delete') => call(session, path(id) + '/' + action, 'POST', { version }),
  report: (session: string, id: string, reason: string) => call(session, path(id) + '/report', 'POST', { reason }),
  restore: (session: string) => call(session, '/restore', 'POST'),
 }
}
