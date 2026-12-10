import { describe, expect, it } from 'vitest';
import { resolveApiBaseUrl } from '../src/utils/apiBase';

describe('resolveApiBaseUrl', () => {
  it('defaults to /api when unset', () => {
    expect(resolveApiBaseUrl(undefined, 'ais-dev.run.app')).toBe('/api');
    expect(resolveApiBaseUrl('', 'localhost')).toBe('/api');
  });

  it('rewrites localhost API URL to same-origin /api on remote hosts', () => {
    expect(resolveApiBaseUrl('http://localhost:3000/api', 'ais-dev-123.asia-east1.run.app')).toBe('/api');
    expect(resolveApiBaseUrl('http://127.0.0.1:3000/api/', 'example.com')).toBe('/api');
  });

  it('preserves localhost API URL during local development', () => {
    expect(resolveApiBaseUrl('http://localhost:3000/api', 'localhost')).toBe('http://localhost:3000/api');
  });

  it('preserves explicit remote API URLs and relative paths', () => {
    expect(resolveApiBaseUrl('https://api.dopmart.vn/api', 'ais-dev.run.app')).toBe('https://api.dopmart.vn/api');
    expect(resolveApiBaseUrl('/api', 'ais-dev.run.app')).toBe('/api');
  });
});
