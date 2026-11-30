import { describe, it, expect, vi } from 'vitest';
import { createHttpClient, HttpError } from '../src/services/http';
describe('HTTP client', () => {
  it('returns JSON and joins base URL', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ ok: true })));
    const request = createHttpClient('/api/', fetcher);
    expect(await request('/products')).toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledWith('/api/products', expect.objectContaining({ credentials: 'same-origin' }));
  });
  it('rejects HTTP errors', async () => {
    const request = createHttpClient('/api', async () => new Response('', { status: 403 }));
    await expect(request('/products')).rejects.toBeInstanceOf(HttpError);
  });
  it('rejects external paths', async () => {
    const request = createHttpClient('/api', vi.fn());
    await expect(request('//example.com')).rejects.toThrow('Invalid API path');
  });
});
