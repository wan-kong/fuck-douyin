import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runtime } from './runtime.mjs';

const nextTick = () => Promise.resolve();

test('旧配置只保留已知键，缺失项补默认值，数值按范围和步长规整', () => {
  const load = runtime();
  const { normalizeConfig, SCHEMA } = load('config/schema');
  const { ICON_PATHS } = load('components/icons');
  const cfg = normalizeConfig({
    enabled: false, video: { skipAd: false, detectInterval: 523, stale: true },
    live: { autoHD: 1, cinemaMode: true },
  });
  assert.equal(cfg.enabled, false);
  assert.equal(cfg.video.skipAd, false);
  assert.equal(cfg.video.detectInterval, 500);
  assert.equal(cfg.video.showSkipToast, true);
  assert.equal('stale' in cfg.video, false);
  assert.equal(cfg.live.autoHD, true);
  assert.equal(cfg.live.cinemaMode, false);
  for (const [input, expected] of [[-1, 100], [10000, 5000], [NaN, 500], [578, 600]]) {
    assert.equal(normalizeConfig({ video: { detectInterval: input } }).video.detectInterval, expected);
  }
  for (const group of SCHEMA) {
    assert.equal(new Set(group.items.map((item) => item.key)).size, group.items.length);
    const sectionIds = new Set((group.sections ?? []).map((s) => s.id));
    for (const item of [group, ...group.items]) assert.ok(ICON_PATHS[item.icon], item.icon);
    if (sectionIds.size) {
      for (const item of group.items) assert.ok(sectionIds.has(item.section), item.key);
    }
  }
});

test('两个 GM 标签页合并陈旧快照，远端通知不会回写', async () => {
  const listeners = new Set();
  let writes = 0;
  let stored;
  const open = () => runtime({
    GM_getValue: () => stored,
    GM_setValue: (key, value) => {
      assert.equal(key, 'fd_config');
      stored = structuredClone(value);
      writes++;
    },
    GM_addValueChangeListener: (_, fn) => { listeners.add(fn); return fn; },
    GM_removeValueChangeListener: (id) => listeners.delete(id),
  })('config/store');
  const a = open();
  const b = open();
  const stopA = a.startConfigSync();
  const stopB = b.startConfigSync();
  a.config.video.skipAd = false;
  await nextTick();
  b.config.live.removeGiftAnim = false;
  await nextTick();
  assert.equal(stored.video.skipAd, false);
  assert.equal(stored.live.removeGiftAnim, false);
  for (const fn of listeners) fn('fd_config', null, stored, true);
  await nextTick();
  assert.equal(a.config.live.removeGiftAnim, false);
  assert.equal(writes, 2);
  a.resetConfig();
  await nextTick();
  assert.equal(stored.video.skipAd && stored.live.removeGiftAnim, true);
  stopA();
  stopB();
  assert.equal(listeners.size, 0);
});

test('没有 GM 时监听同源 storage 事件，卸载后停止同步', async () => {
  const window = new EventTarget();
  let stored = '{broken';
  const localStorage = { getItem: () => stored, setItem: (_, value) => { stored = value; } };
  const { config, startConfigSync } = runtime({ window, localStorage })('config/store');
  const stop = startConfigSync();
  assert.equal(config.enabled, true);
  config.enabled = false;
  await nextTick();
  assert.equal(JSON.parse(stored).enabled, false);
  const notify = () => window.dispatchEvent(Object.assign(new Event('storage'), { key: 'fd_config' }));
  stored = '{"enabled":true}';
  notify();
  await nextTick();
  assert.equal(config.enabled, true);
  assert.equal(stored, '{"enabled":true}');
  stop();
  stored = '{"enabled":false}';
  notify();
  assert.equal(config.enabled, true);
});

test('面板在中线、四角、窄屏与矮窗口均保留外边距', () => {
  const { panelPlacement } = runtime()('composables/useDraggable');
  for (const width of [280, 480, 1280]) for (const height of [240, 480, 720, 1080]) {
    for (const x of [16, width / 2 - 20, width - 56]) for (const y of [16, height / 2 - 20, height - 56]) {
      const { style } = panelPlacement({ x, y }, width, height);
      const left = x + parseFloat(style.left);
      const top = y + parseFloat(style.top);
      assert.ok(left >= 12 && left + parseFloat(style.width) <= width - 12);
      assert.ok(top >= 12 && top + parseFloat(style.height) <= height - 12);
    }
  }
});
