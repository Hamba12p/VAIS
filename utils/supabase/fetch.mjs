/**
 * Retry only reads after transport failures. Writes are never replayed here.
 * @param {typeof fetch} implementation
 * @param {number} timeoutMs
 * @returns {typeof fetch}
 */
export function createResilientFetch(implementation = fetch, timeoutMs = 15000) {
  return async (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const callerSignal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    for (let attempt = 0; ; attempt++) {
      const deadline = AbortSignal.timeout(timeoutMs);
      const signal = callerSignal ? AbortSignal.any([callerSignal, deadline]) : deadline;
      try { return await implementation(input, { ...init, signal }); }
      catch (error) {
        if (attempt > 0 || !['GET', 'HEAD'].includes(method) || callerSignal?.aborted) throw error;
        await new Promise(resolve => setTimeout(resolve, 300));
      }
    }
  };
}
export const resilientFetch = createResilientFetch();
