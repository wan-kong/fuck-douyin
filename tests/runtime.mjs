// Each simulated userscript tab gets its own module cache, globals and clock.
// Use the project's TypeScript compiler and Preact Signals directly.
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import ts from 'typescript';
import * as signals from '@preact/signals';
import * as preact from 'preact';
import * as preactHooks from 'preact/hooks';

const compiled = new Map();
export function runtime(globals = {}) {
  const modules = new Map([
    ['@preact/signals', signals],
    ['preact', preact],
    ['preact/hooks', preactHooks],
  ]);
  const context = createContext({ AbortController, ...globals });
  function load(id) {
    if (modules.has(id)) return modules.get(id);
    if (!compiled.has(id)) {
      const source = readFileSync(`src/${id}.ts`, 'utf8');
      const { outputText } = ts.transpileModule(source, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
      });
      compiled.set(id, `(function(exports, require) { ${outputText}\n })`);
    }
    const result = {};
    modules.set(id, result);
    const init = runInContext(compiled.get(id), context, { filename: `src/${id}.ts` });
    init(result, (name) => load(name.startsWith('.') ? posix.join(posix.dirname(id), name) : name.replace(/^@\//, '')));
    return result;
  }
  return load;
}

export function clock() {
  let now = 0;
  let id = 0;
  const tasks = new Map();
  function schedule(fn, ms, repeat = 0) {
    tasks.set(++id, { fn, due: now + ms, repeat });
    return id;
  }
  async function advance(ms) {
    const end = now + ms;
    for (;;) {
      await new Promise((resolve) => setImmediate(resolve));
      const [key, task] = [...tasks].sort((a, b) => a[1].due - b[1].due)[0] ?? [];
      if (!task || task.due > end) break;
      now = task.due;
      if (task.repeat) task.due += task.repeat;
      else tasks.delete(key);
      task.fn();
    }
    now = end;
  }
  return {
    advance, tasks, performance: { now: () => now },
    window: Object.assign(new EventTarget(), {
      innerWidth: 1280, innerHeight: 720,
      getComputedStyle: () => ({ visibility: 'visible', display: 'block' }),
      setTimeout: schedule, setInterval: (fn, ms) => schedule(fn, ms, ms),
      clearInterval: (key) => tasks.delete(key), clearTimeout: (key) => tasks.delete(key),
    }),
  };
}

export class Observer {
  observe() {}
  disconnect() {}
}

export class InputEvent {
  constructor(type, init) { Object.assign(this, { type }, init); }
}
