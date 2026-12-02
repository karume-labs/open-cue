// A dead torrent index must not stall the whole source search. Keep each
// request bounded so one hanging provider cannot hide results from another.
const TORRENT_REQUEST_TIMEOUT_MS = 4_500;

export const fetchWithTimeout = async (
  input: Parameters<typeof fetch>[0],
  init?: Parameters<typeof fetch>[1],
  timeoutMs: number = TORRENT_REQUEST_TIMEOUT_MS,
): Promise<Response> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
};

// Resolve with a fallback when a provider is too slow, even if its underlying
// request is still winding down.
export const withTorrentTimeout = async <T>(
  promise: Promise<T>,
  fallback: T,
  timeoutMs: number = TORRENT_REQUEST_TIMEOUT_MS,
): Promise<T> => {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise.catch(() => fallback),
      new Promise<T>((resolve) => {
        timeout = setTimeout(() => resolve(fallback), timeoutMs);
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
};
