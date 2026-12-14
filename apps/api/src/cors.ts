// An explicit allowlist is authoritative, including when running locally.
export function apiOrigins(configured: string | undefined, environment: string | undefined) {
  const defaults = ['http://localhost:5173', 'http://localhost:5174'];
  if (environment !== 'production') {
    defaults.push('http://localhost:5175', 'http://127.0.0.1:5175');
  }
  const origins = configured
    ? configured.split(',').map(value => value.trim()).filter(Boolean)
    : defaults;
  if (origins.includes('*')) throw new Error('Wildcard CORS is not allowed');
  return origins;
}
