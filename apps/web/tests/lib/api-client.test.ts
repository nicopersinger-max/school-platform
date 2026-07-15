import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, ApiError } from '@/lib/api-client';

function response(body: unknown, init: { status?: number; ok?: boolean; statusText?: string } = {}): Response {
  const status = init.status ?? 200;
  return {
    ok: init.ok ?? (status >= 200 && status < 300),
    status,
    statusText: init.statusText ?? '',
    json: async () => body,
  } as Response;
}

describe('apiClient', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('falls back to statusText when an error response has no message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(response({}, { ok: false, status: 500, statusText: 'Internal Server Error' }))
    );
    await expect(apiClient.get('/x')).rejects.toMatchObject(
      new ApiError(500, 'Internal Server Error')
    );
  });

  it('returns undefined for a 204 No Content response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(null, { status: 204 })));
    await expect(apiClient.delete('/x')).resolves.toBeUndefined();
  });

  it('patch works without a body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    await apiClient.patch('/x');
    expect(fetchMock).toHaveBeenCalledWith(
      '/x',
      expect.objectContaining({ method: 'PATCH', body: undefined })
    );
  });
});
