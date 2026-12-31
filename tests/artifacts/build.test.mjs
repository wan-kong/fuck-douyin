import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const code = readFileSync('dist/fuck-douyin.user.js', 'utf8');
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

function makeNode(tag = 'div') {
  const attrs = new Map();
  const node = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    id: '',
    className: '',
    hidden: false,
    disabled: false,
    isConnected: false,
    parentNode: null,
    childNodes: [],
    style: { setProperty() {} },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    removeAttribute(k) { attrs.delete(k); },
    addEventListener() {},
    removeEventListener() {},
    focus() {},
    appendChild(child) {
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    },
    insertBefore(child, ref) {
      child.parentNode = this;
      const idx = ref ? this.childNodes.indexOf(ref) : -1;
      if (idx === -1) this.childNodes.push(child);
      else this.childNodes.splice(idx, 0, child);
      return child;
    },
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx !== -1) this.childNodes.splice(idx, 1);
      child.parentNode = null;
      return child;
    },
    remove() { this.isConnected = false; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
  };
  Object.defineProperty(node, 'firstChild', { get: () => node.childNodes[0] ?? null });
  Object.defineProperty(node, 'nextSibling', {
    get: () => {
      const siblings = node.parentNode?.childNodes;
      if (!siblings) return null;
      const idx = siblings.indexOf(node);
      return idx === -1 ? null : siblings[idx + 1] ?? null;
    },
  });
  return node;
}

function makeText(text) {
  const node = {
    nodeType: 3,
    data: String(text),
    parentNode: null,
    get textContent() { return this.data; },
    set textContent(v) { this.data = String(v); },
  };
  Object.defineProperty(node, 'nextSibling', {
    get: () => {
      const siblings = node.parentNode?.childNodes;
      if (!siblings) return null;
      const idx = siblings.indexOf(node);
      return idx === -1 ? null : siblings[idx + 1] ?? null;
    },
  });
  return node;
}

test('脚本元数据、面板版本、发布标签和授权保持一致且无外部 CDN 依赖', () => {
  assert.equal(code.match(/@version\s+(\S+)/)?.[1], version);
  assert.ok(code.includes(`"${version}"`) || code.includes(`v${version}`));
  if (process.env.GITHUB_REF_TYPE === 'tag') assert.equal(process.env.GITHUB_REF_NAME, 'v' + version);
  assert.deepEqual([...code.matchAll(/@match\s+(\S+)/g)].map((m) => m[1]).sort(),
    ['https://douyin.com/*', 'https://live.douyin.com/*', 'https://www.douyin.com/*']);
  assert.match(code, /@noframes/);
  assert.doesNotMatch(code, /@require\b/);
  assert.doesNotMatch(code, /fonts\.googleapis|__APP_VERSION__/);
  for (const grant of ['GM_getValue', 'GM_setValue', 'GM_addValueChangeListener', 'GM_removeValueChangeListener']) {
    assert.ok(code.match(new RegExp('@grant\\s+' + grant + '\\b')));
  }
});

test('重复注入只启动一次，替换 body 后挂回原节点', () => {
  let observe;
  const nodes = new Map();
  const body = {
    appendChild(el) {
      el.isConnected = true;
      if (el.id) nodes.set(el.id, el);
      return el;
    },
  };
  const document = Object.assign(new EventTarget(), {
    body,
    head: body,
    hidden: false,
    documentElement: { clientWidth: 1280, clientHeight: 720 },
    createElement: (tag) => makeNode(tag),
    createElementNS: (_ns, tag) => makeNode(tag),
    createTextNode: (text) => makeText(text),
    getElementById: (id) => {
      const el = nodes.get(id);
      return el?.isConnected ? el : null;
    },
    querySelector: () => null,
    querySelectorAll: () => [],
  });
  const window = Object.assign(new EventTarget(), {
    innerWidth: 1280,
    innerHeight: 720,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: (fn) => fn(),
  });
  window.top = window;
  const sandbox = {
    window,
    document,
    location: { hostname: 'www.douyin.com', pathname: '/' },
    requestAnimationFrame: window.requestAnimationFrame,
    cancelAnimationFrame() {},
    queueMicrotask,
    setTimeout: () => 0,
    clearTimeout() {},
    GM_getValue: () => ({ enabled: false }),
    GM_setValue() {},
    GM_addStyle() {},
    MutationObserver: class { constructor(cb) { observe = cb; } observe() {} disconnect() {} },
  };
  runInNewContext(code, sandbox);
  const original = nodes.get('fd-root-box');
  assert.ok(original);
  const initialChildren = original.childNodes.length;
  assert.equal(initialChildren, 1);
  runInNewContext(code, sandbox);
  assert.equal(nodes.get('fd-root-box'), original);
  assert.equal(original.childNodes.length, initialChildren);
  original.isConnected = false;
  document.body = { appendChild(el) { el.isConnected = true; nodes.set(el.id, el); return el; } };
  observe();
  assert.equal(nodes.get('fd-root-box'), original);
  assert.equal(original.isConnected, true);
});
