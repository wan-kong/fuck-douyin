import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clock, InputEvent, Observer, runtime } from './runtime.mjs';

function live() {
  const time = clock();
  const location = { hostname: 'live.douyin.com', pathname: '/123' };
  const nodes = new Map();
  const elements = new Map();
  function element() {
    return {
      clicks: 0, isConnected: true, closest: () => null,
      getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [],
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 80, height: 40 }),
      dispatchEvent(event) { if (event.type === 'click') this.clicks++; },
      classList: { contains: () => false },
      contains(node) { return node === this; },
    };
  }
  const document = {
    ...element(), querySelectorAll: (s) => elements.has(s) ? [elements.get(s)] : [],
    getElementById: (id) => nodes.get(id),
    createElement: () => ({ remove() { nodes.delete(this.id); } }),
    head: { appendChild: (el) => nodes.set(el.id, el) },
  };
  const load = runtime({
    document, location, window: time.window, getComputedStyle: time.window.getComputedStyle,
    HTMLInputElement: class {}, MouseEvent: InputEvent, MutationObserver: Observer,
  });
  const { LIVE } = load('core/liveSelectors');
  const { issues } = load('core/diagnostics');
  const { config } = load('config/store');
  const { pageVisible } = load('core/lifecycle');
  config.live.autoHD = config.live.removeAdvancedDanmaku = config.live.blockGiftMsg = false;
  const button = element();
  elements.set(LIVE.player, element());
  elements.set(LIVE.gift.button, button);
  function addPanel() {
    const toggle = element();
    const label = { textContent: '屏蔽礼物特效' };
    const panel = { ...element(), querySelectorAll: () => panel.rows, rows: [] };
    label.parentElement = {
      parentElement: panel, querySelectorAll: (s) => s === LIVE.toggle ? [toggle] : [label, toggle],
    };
    elements.set(LIVE.gift.panel, panel);
    return { toggle, panel, label };
  }
  const start = load('features/live').startLiveEngine;
  return { ...time, location, start, nodes, config, pageVisible, button, issues, addPanel };
}

test('直播开关延迟加载后仍会重试，确认成功后不再操作', async () => {
  const f = live();
  const { toggle, panel, label } = f.addPanel();
  toggle.getAttribute = (name) => name === 'aria-checked' ? String(toggle.clicks > 0) : null;
  const stop = f.start();
  await f.advance(500);
  panel.rows.push(label);
  await f.advance(30000);
  assert.equal(toggle.clicks, 1);
  assert.deepEqual(Object.keys(f.issues), []);
  stop();
  assert.equal(f.nodes.size, 0);
  assert.equal(f.tasks.size, 0);
});

test('切换房间、页面隐藏或关闭总开关都能中断面板等待', async () => {
  for (const change of ['room', 'hidden', 'off']) {
    const f = live();
    const stop = f.start();
    await f.advance(400);
    if (change === 'room') f.location.pathname = '/456';
    if (change === 'hidden') f.pageVisible.value = false;
    if (change === 'off') f.config.enabled = false;
    await f.advance(1500);
    assert.equal(f.button.clicks, 0, change);
    if (change === 'off') assert.equal(f.nodes.size, 0);
    stop();
    assert.equal(f.tasks.size, 0);
  }
});

test('缺失直播面板最多尝试五次，未知开关状态不会误点', async () => {
  const f = live();
  const stop = f.start();
  await f.advance(60000);
  assert.equal(f.button.clicks, 5);
  assert.ok(f.issues['live.gift']);
  f.config.live.removeGiftAnim = false;
  assert.deepEqual(Object.keys(f.issues), []);
  const { toggle, panel, label } = f.addPanel();
  panel.rows.push(label);
  f.config.live.removeGiftAnim = true;
  await f.advance(30000);
  assert.equal(toggle.clicks, 0);
  assert.ok(f.issues['live.gift']);
  stop();
});
