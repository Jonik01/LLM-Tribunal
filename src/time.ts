/** Small helpers for time limits. */

/** Gives up waiting when the signal fires, even if the work itself ignores the signal. */
export function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const giveUp = () => reject(signal.reason)
    if (signal.aborted) giveUp()
    else signal.addEventListener('abort', giveUp, { once: true })
    // Always listen to the work, so that a failure after giving up is not left unhandled.
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', giveUp))
  })
}

/** Runs work with a time limit of its own. A signal from outside can end it earlier. */
export async function within<T>(ms: number, message: string, work: (signal: AbortSignal) => Promise<T>, outside?: AbortSignal): Promise<T> {
  const limit = new AbortController()
  const stop = () => limit.abort(new Error('The trial was stopped from outside.'))
  if (outside?.aborted) stop()
  outside?.addEventListener('abort', stop, { once: true })
  const timer = setTimeout(() => limit.abort(new Error(message)), ms)
  try {
    return await work(limit.signal)
  } finally {
    clearTimeout(timer)
    outside?.removeEventListener('abort', stop)
  }
}

export function pause(ms: number, signal: AbortSignal): Promise<void> {
  let timer: NodeJS.Timeout
  return untilAborted(new Promise<void>((resolve) => { timer = setTimeout(resolve, ms) }), signal).finally(() => clearTimeout(timer))
}
