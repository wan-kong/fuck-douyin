import { reactive, watch } from 'vue';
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

export const config = reactive(readConfig());

/** Keep group references stable for UI bindings and feature watchers. */
function applyConfig(next: AppConfig): void {
  config.enabled = next.enabled;
  for (const { id } of SCHEMA) Object.assign(config[id], next[id]);
}

export function startConfigSync(): () => void {
  let baseline = normalizeConfig(config);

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

    // The watcher may run again after applying another tab's changes.
    // Keep unsaved edits dirty if the manager temporarily denies writes.
    if (!changed || saveValue(STORAGE_KEY, next)) baseline = next;
    applyConfig(next);
  }

  const unsubscribe = onValueChange(STORAGE_KEY, sync);
  sync();
  const stop = watch(config, sync, { deep: true });
  return () => {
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
