import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as vue from 'vue';

const code = readFileSync('dist/fuck-douyin.user.js', 'utf8');
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));

test('脚本元数据、面板版本、发布标签和授权保持一致', () => {
  assert.equal(code.match(/@version\s+(\S+)/)?.[1], version);
  assert.ok(code.includes(`const version = "${version}"`));
  if (process.env.GITHUB_REF_TYPE === 'tag') assert.equal(process.env.GITHUB_REF_NAME, 'v' + version);
  assert.deepEqual([...code.matchAll(/@match\s+(\S+)/g)].map((m) => m[1]).sort(),
    ['https://douyin.com/*', 'https://live.douyin.com/*', 'https://www.douyin.com/*']);
  assert.match(code, /@noframes/);
  assert.doesNotMatch(code, /fonts\.googleapis|__APP_VERSION__/);
  for (const grant of ['GM_getValue', 'GM_setValue', 'GM_addValueChangeListener', 'GM_removeValueChangeListener']) {
    assert.ok(code.match(new RegExp('@grant\\s+' + grant + '\\b')));
  }
});

test('重复注入只启动一次，替换 body 后挂回原节点', () => {
  let mounts = 0;
  let observe;
  const nodes = new Map();
  const body = { appendChild(el) { el.isConnected = true; nodes.set(el.id, el); } };
  const document = Object.assign(new EventTarget(), {
    body, documentElement: {}, getElementById: (id) => nodes.get(id),
    createElement: () => ({ remove() { nodes.delete(this.id); } }),
  });
  const sandbox = {
    window: new EventTarget(), document, location: { hostname: 'www.douyin.com' },
    GM_getValue: () => ({ enabled: false }), GM_addStyle() {},
    Vue: { ...vue, createApp: () => ({ mount() { mounts++; } }) },
    MutationObserver: class { constructor(cb) { observe = cb; } observe() {} disconnect() {} },
  };
  sandbox.window.top = sandbox.window;
  runInNewContext(code, sandbox);
  const original = nodes.get('fd-root-box');
  runInNewContext(code, sandbox);
  assert.equal(mounts, 1);
  assert.equal(nodes.get('fd-root-box'), original);
  nodes.clear();
  original.isConnected = false;
  document.body = { ...body };
  observe();
  assert.equal(nodes.get('fd-root-box'), original);
});
