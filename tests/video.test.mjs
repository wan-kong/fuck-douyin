import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clock, InputEvent, Observer, runtime } from './runtime.mjs';

class Label {
  constructor(text, role = 'label') {
    this.textContent = text;
    this.role = role;
  }
  isConnected = true;
  children = [];
  clicks = 0;
  getAttribute() { return null; }
  getBoundingClientRect() { return { left: 80, top: 300, right: 160, bottom: 324, width: 80, height: 24 }; }
  closest(selector) {
    if (this.disabled && selector.includes('[disabled]')) return this;
    if (this.role === 'option' && selector.includes('[role="menu"]')) return this;
    return null;
  }
  matches(selector) { return this.role === 'trigger' && selector.includes('button'); }
  contains(el) { return el === this; }
  dispatchEvent() {}
  click() {
    this.clicks++;
    if (this.trigger) this.trigger.textContent = this.textContent;
  }
}

function slide(key, ...texts) {
  const labels = texts.map((text) => new Label(text));
  const attrs = new Map([['data-e2e-vid', key]]);
  const root = {
    labels, attrs, isConnected: true, dispatchEvent() {},
    closest: () => null,
    matches: (s) => s.includes('feed-active-video'),
    getAttribute: (k) => attrs.get(k),
    setAttribute: (k, v) => attrs.set(k, v),
    removeAttribute: (k) => attrs.delete(k),
    contains: (node) => labels.includes(node),
    querySelector: (s) => s === 'video' ? video : null,
    querySelectorAll: (s) => s.includes('span') ? labels : [],
  };
  const video = {
    top: 0, getAttribute: () => null,
    closest: (s) => s.includes('feed-active-video') ? root : null,
    getBoundingClientRect() {
      return { left: 10, right: 900, width: 890, top: this.top, bottom: this.top + 650, height: 650 };
    },
  };
  return { video, root };
}

function feed() {
  const time = clock();
  const { window } = time;
  const keys = [];
  const nodes = new Map();
  const body = {
    appendChild: (el) => nodes.set(el.id, el),
    dispatchEvent: (event) => keys.push(event.key),
    closest: () => null,
  };
  const document = Object.assign(new EventTarget(), {
    body, head: body, activeElement: body, slides: [],
    createElement: () => ({ style: {}, remove() { nodes.delete(this.id); } }),
    getElementById: (id) => nodes.get(id),
    querySelector: () => null,
    querySelectorAll(s) {
      if (s === 'video') return this.slides.map((item) => item.video);
      if (s.includes('feed-active-video')) return this.slides.map((item) => item.root);
      return [];
    },
  });
  const location = { hostname: 'www.douyin.com', pathname: '/' };
  const load = runtime({
    window, document, location, performance: time.performance,
    getComputedStyle: window.getComputedStyle, clearTimeout: window.clearTimeout,
    MutationObserver: Observer, KeyboardEvent: InputEvent, PointerEvent: InputEvent,
    HTMLElement: Label, Element: Label,
  });
  const { config } = load('config/store');
  const { issues } = load('core/diagnostics');
  const start = load('features/index').startFeatures;
  const switchTo = (item) => {
    document.slides = [item];
    document.dispatchEvent(new Event('play'));
  };
  return { ...time, start, load, config, document, location, issues, keys, nodes, switchTo };
}

test('排除预加载视频，换片后重新选择最高可用画质，忽略菜单外文案和禁用档位', async () => {
  const f = feed();
  const first = slide('a');
  first.root.labels.push(new Label('原画', 'trigger'));
  const second = slide('b', '8K');
  const trigger = new Label('智能', 'trigger');
  const best = Object.assign(new Label('超清 2K', 'option'), { trigger });
  const disabled = Object.assign(new Label('超清 4K', 'option'), { disabled: true });
  second.root.labels.push(trigger, new Label('高清 1080P', 'option'), best, disabled);
  second.video.top = 680;
  f.document.slides = [second, first];
  const stop = f.start();
  await f.advance(800);
  assert.equal(first.root.attrs.has('data-fd-player'), true);
  assert.equal(best.clicks, 0);
  second.video.top = 0;
  f.switchTo(second);
  await f.advance(2000);
  assert.equal(best.clicks, 1);
  assert.equal(disabled.clicks, 0);
  assert.equal(trigger.textContent, '超清 2K');
  assert.deepEqual(Object.keys(f.issues), []);
  stop();
  assert.equal(f.tasks.size, 0);
});

test('画质菜单等待中切片、停用或进入后台都不会点击旧选项', async () => {
  for (const action of ['replace', 'disable', 'hide']) {
    const f = feed();
    const first = slide('a');
    const option = new Label('4K', 'option');
    first.root.labels.push(new Label('智能', 'trigger'), option);
    f.switchTo(first);
    const stop = f.start();
    await f.advance(180);
    if (action === 'disable') f.config.enabled = false;
    if (action === 'replace') f.switchTo(slide('new'));
    if (action === 'hide') {
      f.document.hidden = true;
      f.document.dispatchEvent(new Event('visibilitychange'));
    }
    await f.advance(1200);
    assert.equal(option.clicks, 0, action);
    if (action !== 'replace') assert.equal(f.tasks.size, 0);
    stop();
  }
});

test('缺失画质控件达到重试上限后提示，停用画质时清除', async () => {
  const f = feed();
  f.switchTo(slide('no-control'));
  const stop = f.start();
  await f.advance(10000);
  assert.match(f.issues['video.autoHD'], /画质/);
  f.config.video.autoHD = false;
  assert.deepEqual(Object.keys(f.issues), []);
  stop();
});

test('单独的营销用语不会触发跳过，有明确标识才跳过，切片后才显示提示', async () => {
  const f = feed();
  f.config.video.autoHD = false;
  f.switchTo(slide('ordinary', '查看详情'));
  const stop = f.start();
  await f.advance(800);
  assert.deepEqual(f.keys, []);
  f.switchTo(slide('ad', '推广', '查看详情'));
  await f.advance(800);
  assert.deepEqual(f.keys, ['ArrowDown']);
  assert.equal(f.nodes.has('fd-feature-toast'), false);
  f.switchTo(slide('normal'));
  await f.advance(100);
  assert.match(f.nodes.get('fd-feature-toast').textContent, /广告/);
  f.config.video.showSkipToast = false;
  await f.advance(10);
  assert.equal(f.nodes.has('fd-feature-toast'), false);
  stop();
});

test('搜索页、聚焦输入框、侧栏内容与视口外标记均不发送按键', async () => {
  const f = feed();
  f.config.video.autoHD = false;
  f.location.pathname = '/search/example';
  f.switchTo(slide('search', '广告'));
  const stop = f.start();
  await f.advance(800);
  f.location.pathname = '/';
  f.document.activeElement = { closest: (s) => s.includes('input'), dispatchEvent: () => f.keys.push('input') };
  f.switchTo(slide('editing', '广告'));
  await f.advance(800);
  f.document.activeElement = f.document.body;
  const card = slide('sidebar', '广告', '直播中');
  card.root.labels[0].closest = (s) => s.includes('drawer');
  card.root.labels[1].getBoundingClientRect = () => ({ left: 100, top: -1, bottom: 20, width: 60, height: 21 });
  f.switchTo(card);
  await f.advance(800);
  assert.deepEqual(f.keys, []);
  stop();
});

test('同一张卡片跳过失败不会重复触发，关闭总开关移除样式和计时器', async () => {
  const f = feed();
  f.config.video.autoHD = false;
  f.switchTo(slide('ad', '广告'));
  const stop = f.start();
  assert.equal(f.nodes.has('fd-video-actions-style'), false);
  f.config.video.hideHeader = true;
  assert.match(f.nodes.get('fd-video-actions-style').textContent, /--header-height:0px/);
  await f.advance(10000);
  assert.deepEqual(f.keys, ['ArrowDown']);
  assert.equal(f.nodes.has('fd-feature-toast'), false);
  assert.ok(f.issues['video.skip']);
  f.config.enabled = false;
  assert.equal(f.nodes.size, 0);
  assert.equal(f.tasks.size, 0);
  assert.deepEqual(Object.keys(f.issues), []);
  stop();
});

test('复用同一播放器时，视频源变化也会重新确认画质', async () => {
  const f = feed();
  const card = slide('');
  const trigger = new Label('原画', 'trigger');
  const choice = Object.assign(new Label('720P', 'option'), { trigger });
  card.root.labels.push(trigger, choice);
  card.video.currentSrc = 'blob:first';
  f.switchTo(card);
  const stop = f.start();
  await f.advance(400);
  trigger.textContent = '智能';
  card.video.currentSrc = 'blob:second';
  f.document.dispatchEvent(new Event('loadedmetadata'));
  await f.advance(2000);
  assert.equal(choice.clicks, 1);
  assert.equal(trigger.textContent, '720P');
  stop();
});

test('连续跳过直播和购物卡片时保留向上浏览方向，并尊重提示开关', async () => {
  const f = feed();
  let wheel;
  const listen = f.window.addEventListener.bind(f.window);
  f.window.addEventListener = (event, callback, options) => {
    if (event === 'wheel') wheel = callback;
    listen(event, callback, options);
  };
  f.config.video.autoHD = false;
  f.config.video.skipShop = true;
  f.config.video.showSkipToast = false;
  f.switchTo(slide('live', '直播中'));
  const stop = f.start();
  wheel({ isTrusted: true, deltaY: -50, deltaX: 0 });
  await f.advance(600);
  f.switchTo(slide('shop', '购物｜已售 100'));
  await f.advance(1100);
  assert.deepEqual(f.keys, ['ArrowUp', 'ArrowUp']);
  assert.equal(f.nodes.has('fd-feature-toast'), false);
  stop();
});

test('切换到后台后停止检测，回到前台只恢复一组任务', async () => {
  const f = feed();
  f.config.video.autoHD = false;
  f.switchTo(slide('ad', '广告'));
  const stop = f.start();
  const activeTimers = f.tasks.size;
  for (let i = 0; i < 3; i++) {
    f.document.hidden = true;
    f.document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(f.tasks.size, 0);
    await f.advance(8000);
    f.document.hidden = false;
    f.document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(f.tasks.size, activeTimers);
  }
  assert.deepEqual(f.keys, []);
  await f.advance(600);
  assert.deepEqual(f.keys, ['ArrowDown']);
  stop();
});

test('隐藏用户头像保留评论区头像和左侧导航栏直播入口', () => {
  const f = feed();
  f.config.video.autoHD = false;
  f.config.video.removeAvatar = true;
  const stop = f.start();
  const css = f.nodes.get('fd-video-actions-style')?.textContent ?? '';
  const rules = css.split('\n').filter(Boolean);
  assert.ok(rules.length > 0);
  for (const rule of rules) {
    assert.match(rule, /^\[data-fd-player\] /);
    assert.ok(rule.endsWith(':not(.comment-item-avatar, .comment-item-avatar *, [data-e2e="comment-list"] *){display:none!important;}'));
    assert.doesNotMatch(rule, /div:has\(>a\[href\*="\/\/live\.douyin\.com"\]\)\{/);
  }
  assert.match(css, /div\[data-click-from="click_icon"\]:has\(\[data-e2e="video-avatar"\], \[data-e2e="feed-follow-icon"\], \[data-e2e="live-avatar"\]\)/);
  assert.match(css, />div>a\[href\*="\/\/live\.douyin\.com"\] img\):has\(~ :is\(/);
  stop();
});

test('顶部栏右侧功能按钮支持按项自定义隐藏，且只作用于菜单直接子项', () => {
  const f = feed();
  f.config.video.autoHD = false;
  const stop = f.start();
  f.config.video.hideHeaderRecharge = true;
  f.config.video.hideHeaderClient = true;
  f.config.video.hideHeaderMore = true;
  f.config.video.hideHeaderWallpaper = true;
  f.config.video.hideHeaderNotice = true;
  f.config.video.hideHeaderMessage = true;
  f.config.video.hideHeaderPost = true;
  f.config.video.hideHeaderAvatar = true;
  const css = f.nodes.get('fd-video-actions-style')?.textContent ?? '';
  const rules = css.split('\n').filter(Boolean);
  assert.equal(rules.length, 9);
  for (const rule of rules) {
    assert.match(rule, /^#douyin-header-menuCt pace-island > div > (div|ul):(has|not)\(/);
  }
  assert.match(css, /\.rechargeMountEl/);
  assert.match(css, /a\[href\*="\/download\/pc\/"\]/);
  assert.match(css, /M17 8\.75H7V7\.25H17V8\.75Z/);
  assert.match(css, /M9\.10335 4\.79386/);
  assert.match(css, /M11\.9998 4\.50037/);
  assert.match(css, /\[data-e2e="im-entry"\]/);
  assert.match(css, /M11\.3487 4\.90125/);
  assert.match(css, /a\[href\*="\/user\/self"\]/);
  f.config.enabled = false;
  assert.equal(f.nodes.has('fd-video-actions-style'), false);
  stop();
});
