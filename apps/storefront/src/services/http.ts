export class HttpError extends Error {
  constructor(public readonly status: number, message: string) { super(message); this.name = 'HttpError'; }
}
export function createHttpClient(baseUrl: string, fetcher: typeof fetch = fetch) {
  return async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Invalid API path');
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');
    if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    const response = await fetcher(baseUrl.replace(/\/$/, '') + path, { ...init, headers, credentials: 'same-origin', signal: init.signal ?? AbortSignal.timeout(10000) });
    if (!response.ok) throw new HttpError(response.status, `API request failed (${response.status})`);
    if (response.status === 204) return undefined as T;
    return await response.json() as T;
  };
}
