import { ref } from 'vue';

export const pageVisible = ref(true);

export function trackVisibility(): () => void {
  const sync = () => { pageVisible.value = !document.hidden; };
  sync();
  document.addEventListener('visibilitychange', sync);
  return () => document.removeEventListener('visibilitychange', sync);
}

/** Cancellation settles the waiting task as well as clearing its timer. */
export function delay(ms: number, signal: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve(false);
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve(true);
    }, ms);
    function cancel() {
      window.clearTimeout(timer);
      resolve(false);
    }
    signal.addEventListener('abort', cancel, { once: true });
  });
}
