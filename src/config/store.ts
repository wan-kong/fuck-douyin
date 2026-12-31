import { batch, effect, signal, type Signal } from '@preact/signals';
import { loadValue, onValueChange, saveValue } from './storage';
import {
  createDefaultConfig,
  normalizeConfig,
  SCHEMA,
  type AppConfig,
  type ConfigValue,
  type GroupId,
} from './schema';

const STORAGE_KEY = 'fd_config';

function readConfig(onError?: AppConfig): AppConfig {
  return normalizeConfig(loadValue<unknown>(STORAGE_KEY, null, onError));
}

function createReactiveConfig(initial: AppConfig): { config: AppConfig; touchAll: () => void } {
  const enabledSignal = signal<boolean>(initial.enabled);
  const allSignals: Signal<unknown>[] = [enabledSignal];
  const root = {} as AppConfig;

  Object.defineProperty(root, 'enabled', {
    enumerable: true,
    get: () => enabledSignal.value,
    set: (v: boolean) => { enabledSignal.value = v; },
  });

  for (const { id, items } of SCHEMA) {
    const groupObj: Record<string, ConfigValue> = {};
    const groupInitial = initial[id] as Record<string, ConfigValue>;
    for (const { key } of items) {
      const s = signal<ConfigValue>(groupInitial[key]);
      allSignals.push(s);
      Object.defineProperty(groupObj, key, {
        enumerable: true,
        get: () => s.value,
        set: (v: ConfigValue) => { s.value = v; },
      });
    }
    Object.defineProperty(root, id, { enumerable: true, value: groupObj });
  }

  return {
    config: root,
    touchAll() {
      for (const s of allSignals) void s.value;
    },
  };
}

const state = createReactiveConfig(readConfig());
export const config: AppConfig = state.config;

/** Keep group references stable for UI bindings and feature effects. */
function applyConfig(next: AppConfig): void {
  batch(() => {
    config.enabled = next.enabled;
    for (const { id } of SCHEMA) Object.assign(config[id], next[id]);
  });
}

export function startConfigSync(): () => void {
  let baseline = normalizeConfig(config);
  let active = true;
  let queued = false;

  // A second tab may have saved a different option before we received its
  // change event. Only overlay local edits onto the most recent snapshot.
  function sync(): void {
    const next = readConfig(baseline);
    const local = normalizeConfig(config);
    let changed = false;
    if (local.enabled !== baseline.enabled && local.enabled !== next.enabled) {
      next.enabled = local.enabled;
      changed = true;
    }

    for (const { id, items } of SCHEMA) {
      const before: Record<string, ConfigValue> = baseline[id];
      const values: Record<string, ConfigValue> = local[id];
      const merged: Record<string, ConfigValue> = next[id];
      for (const { key } of items) {
        if (values[key] !== before[key] && values[key] !== merged[key]) {
          merged[key] = values[key];
          changed = true;
        }
      }
    }

    // Keep unsaved edits dirty if the manager temporarily denies writes.
    if (!changed || saveValue(STORAGE_KEY, next)) baseline = next;
    applyConfig(next);
  }

  function scheduleSync(): void {
    if (queued || !active) return;
    queued = true;
    void Promise.resolve().then(() => {
      queued = false;
      if (active) sync();
    });
  }

  const unsubscribe = onValueChange(STORAGE_KEY, sync);
  sync();
  let first = true;
  const stop = effect(() => {
    state.touchAll();
    if (first) {
      first = false;
      return;
    }
    scheduleSync();
  });

  return () => {
    active = false;
    stop();
    unsubscribe();
  };
}

export function resetConfig(): void {
  applyConfig(createDefaultConfig());
}

export function activeCount(groupId: GroupId): number {
  return Object.values(config[groupId]).filter((value) => value === true).length;
}
