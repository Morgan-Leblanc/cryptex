import { vi } from 'vitest';

type Handler = (url: string, init?: RequestInit) => { status?: number; body: unknown } | undefined;

/** Remplace fetch par une fonction qui répond selon `handler` (200 par défaut). */
export function mockFetch(handler: Handler) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const result = handler(url, init) ?? { status: 404, body: { error: 'not mocked' } };
    return new Response(JSON.stringify(result.body), {
      status: result.status ?? 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}
