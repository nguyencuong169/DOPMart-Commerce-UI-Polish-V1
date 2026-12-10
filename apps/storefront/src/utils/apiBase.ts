const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * Resolve API base URL safely for both local multi-port development and remote preview origins.
 * If VITE_API_BASE_URL points to localhost while the page is served from a remote origin
 * (such as *.run.app), fall back to the same-origin path (e.g. '/api') so browser requests succeed.
 */
export function resolveApiBaseUrl(
  configured?: string | null,
  currentHostname?: string,
): string {
  const raw = (configured || '').trim().replace(/\/+$/, '');
  if (!raw) return '/api';

  const host =
    currentHostname ??
    (typeof window !== 'undefined' && window.location ? window.location.hostname : '');

  if (host) {
    try {
      const parsed = new URL(raw);
      if (LOCAL_HOSTS.has(parsed.hostname) && parsed.hostname !== host) {
        const pathname = parsed.pathname.replace(/\/+$/, '');
        return pathname || '/api';
      }
    } catch {
      // Relative path such as '/api' — keep as-is.
    }
  }

  return raw;
}
