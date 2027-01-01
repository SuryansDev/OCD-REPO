import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchWithTimeout } from '@/lib/platformFetch';

afterEach(() => vi.unstubAllGlobals());

/** Answers at once, and then never sends the text. */
const stubHangingText = () =>
  vi.stubGlobal('fetch', async (_url: string, { signal }: RequestInit) =>
    new Response(new ReadableStream({ start: (text) => signal!.addEventListener('abort', () => text.error(signal!.reason)) })));

describe('a request with a timeout', () => {
  it('also ends when the text of the answer never comes', async () => {
    stubHangingText();
    const response = await fetchWithTimeout('https://codeforces.com', {}, 20);
    const ended = await Promise.race([response.text().catch(() => 'ended'), new Promise((resolve) => setTimeout(() => resolve('still waiting'), 500))]);
    expect(ended).toBe('ended');
  });
});
