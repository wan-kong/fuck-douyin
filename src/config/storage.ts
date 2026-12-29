/**
 * Tiny persistence helper shared by the config store and UI state (e.g. the
 * float button position). Uses Tampermonkey's GM storage when present, and
 * falls back to localStorage so everything also works in a plain dev browser.
 */

type GMGet = (key: string, def?: unknown) => unknown;
type GMSet = (key: string, value: unknown) => void;

const gmGet: GMGet | undefined =
  typeof GM_getValue === 'function' ? GM_getValue : undefined;
const gmSet: GMSet | undefined =
  typeof GM_setValue === 'function' ? GM_setValue : undefined;

export function loadValue<T>(key: string, fallback: T, onError = fallback): T {
  try {
    if (gmGet) {
      const value = gmGet(key, null);
      return value == null ? fallback : (value as T);
    }
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return onError;
  }
}

export function saveValue(key: string, value: unknown): boolean {
  try {
    if (gmSet) gmSet(key, value);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Subscribe only to other tabs, and re-read the latest value on notification. */
export function onValueChange(key: string, notify: () => void): () => void {
  if (gmGet) {
    if (
      typeof GM_addValueChangeListener === 'function' &&
      typeof GM_removeValueChangeListener === 'function'
    ) {
      try {
        const id = GM_addValueChangeListener(key, (_key, _oldValue, _newValue, remote) => {
          if (remote) notify();
        });
        return () => GM_removeValueChangeListener(id);
      } catch {
        // Some managers expose the API even when listener registration is unavailable.
      }
    }
    // Managers without GM change listeners still refresh on returning to a tab.
    window.addEventListener('focus', notify);
    return () => window.removeEventListener('focus', notify);
  }

  function onStorage(event: StorageEvent): void {
    if (event.key === key || event.key === null) notify();
  }
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
