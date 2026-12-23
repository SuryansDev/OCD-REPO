/**
 * Shared HTTP helpers for talking to Codeforces and LeetCode.
 */

export const DEFAULT_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
};

// ─── Fetch helper with strict socket timeout ────────────────
export async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

// ─── Disciplined Global Codeforces Request Pacer ────────────
// Paces start times so Codeforces ~5 req/s IP cap isn't burst-violated while overlapping RTT.
const CF_BASE_GAP_MS = 230;
let cfQueueChain: Promise<any> = Promise.resolve();
let cfLastStartMs = 0;
let cfMinGapMs = CF_BASE_GAP_MS;

export function scheduleCFCall<T>(fn: () => Promise<T>): Promise<T> {
  const task = cfQueueChain.then(async () => {
    const now = Date.now();
    const waitMs = Math.max(0, cfLastStartMs + cfMinGapMs - now);
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    cfLastStartMs = Date.now();
  });
  cfQueueChain = task.catch(() => {});
  return task.then(fn);
}

export function noteCFRateLimit() {
  cfMinGapMs = Math.min(500, cfMinGapMs + 60);
}

export function resetCFPace() {
  cfMinGapMs = CF_BASE_GAP_MS;
}
