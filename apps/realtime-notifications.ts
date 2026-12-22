// Invalidation-only SSE client shared by the Storefront and Admin bells.
// The authenticated inbox GET remains the only source of notice data.
export function subscribeNotificationEvents(
  connect: (signal: AbortSignal) => Promise<Response>,
  onChange: () => void,
  onSignal?: (kind: string) => void,
  options: { stopOnAuthError?: boolean } = {},
): () => void {
  const idleMs = 40_000;
  const maxDelay = 30_000;
  let stopped = false;
  let delay = 1_000;
  let controller: AbortController | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;

  async function open() {
    if (stopped) return;
    const attempt = new AbortController();
    controller = attempt;
    let idle: ReturnType<typeof setTimeout> | undefined;
    const armIdle = () => {
      clearTimeout(idle);
      idle = setTimeout(() => attempt.abort(), idleMs);
    };
    armIdle();
    try {
      const response = await connect(attempt.signal);
      if (options.stopOnAuthError && (response.status === 401 || response.status === 403)) {
        stopped = true;
        await response.body?.cancel().catch(() => undefined);
        return;
      }
      if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
        await response.body?.cancel();
        return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let pending = '';
      let data: string[] = [];
      try {
        while (!stopped && !attempt.signal.aborted) {
          const chunk = await reader.read();
          if (chunk.done) break;
          armIdle();
          pending += decoder.decode(chunk.value, { stream: true });
          if (pending.length > 32_768) break;
          const lines = pending.split('\n');
          pending = lines.pop() ?? '';
          for (const raw of lines) {
            const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
            if (line.startsWith('data:')) {
              if (data.length >= 16) throw Error('Invalid notification event');
              data.push(line.slice(5).replace(/^ /, ''));
            } else if (line === '' && data.length) {
              const message = data.join('\n');
              data = [];
              try {
                const event = JSON.parse(message) as { kind?: string };
                if (event.kind === 'sync' || event.kind === 'heartbeat') delay = 1_000;
                if (!stopped && !attempt.signal.aborted) {
                  if (event.kind === 'sync') onChange();
                  else if (typeof event.kind === 'string' && event.kind !== 'heartbeat') onSignal?.(event.kind);
                }
              } catch {
                // Ignore malformed frames; the next canonical snapshot is authoritative.
              }
            }
          }
        }
      } finally {
        await reader.cancel().catch(() => undefined);
        reader.releaseLock();
      }
    } catch {
      // An interrupted connection falls back to the inbox poll while reconnecting.
    } finally {
      clearTimeout(idle);
      if (controller === attempt) controller = undefined;
      if (!stopped) {
        retry = setTimeout(() => { void open(); }, delay);
        delay = Math.min(maxDelay, delay * 2);
      }
    }
  }

  void open();
  return () => {
    stopped = true;
    clearTimeout(retry);
    controller?.abort();
  };
}
