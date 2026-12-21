export type ClassifiedDraft = { type: string; title: string; body: string; contact: string }
export type LiveClassified = ClassifiedDraft & {
 id: string; own: boolean; expired: boolean; created: number; until: number; ended: boolean; version: number
 author: string; likeCount: number; commentCount: number; liked: boolean
}
export type ClassifiedComment = { id: string; author: string; own: boolean; body: string; created: number }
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
   const failure = error as {status?: number; detail?: unknown}
   if (failure.status === 401) api.expire(session)
   // The per-account limit (429) carries its own message; other 429s are plain rate limits.
   if (failure.status === 429 && typeof failure.detail === 'string' && failure.detail.includes('tin hiển thị')) throw Object.assign(Error(failure.detail), { status: 429 })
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
 like: (session: string, id: string) => call<{ liked: boolean; likeCount: number }>(session, path(id) + '/like', 'POST', {}),
 comments: (session: string, id: string) => call<{ comments: ClassifiedComment[] }>(session, path(id) + '/comments'),
 comment: (session: string, id: string, body: string) => call<ClassifiedComment>(session, path(id) + '/comments', 'POST', { body }),
 removeComment: (session: string, id: string, commentId: string) => call(session, path(id) + '/comments/' + encodeURIComponent(commentId) + '/delete', 'POST', {}),
 }
}
