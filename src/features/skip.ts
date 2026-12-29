import { watch, type ShallowRef } from 'vue';
import { config } from '@/config/store';
import { reportIssue } from '@/core/diagnostics';
import { pageVisible } from '@/core/lifecycle';
import { isCurrentPlayer, isFeedCard, type ActivePlayer } from '@/core/player';
import { AD_BADGE, AD_MARKER, CART, IGNORE_INPUT, IGNORE_MUTATIONS, LIVE_AVATAR, SIDEBAR } from '@/core/selectors';
import { dismissToast, showToast } from './toast';

const COOLDOWN_MS = 1000;
const CONFIRM_MS = 2500;
const AD_LABEL = /(^|[·|｜/\\\-【[(（])(?:广告|品牌广告)([·|｜/\\\-】\])）]|$)/;
const AD_CTA = /立即(了解|查看|领取|体验|下载|预约|咨询|购买)|去看看|查看详情|了解详情/;

function visibleMarker(el: Element, maxWidth = Infinity, maxHeight = Infinity): boolean {
  if (el.closest(SIDEBAR + ', [aria-hidden="true"], [hidden]')) return false;
  const rect = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  return rect.top >= 0 && rect.bottom <= window.innerHeight &&
    rect.left >= 0 && rect.left < window.innerWidth * 0.66 &&
    rect.width > 10 && rect.width < maxWidth && rect.height > 10 && rect.height < maxHeight &&
    style.visibility !== 'hidden' && style.opacity !== '0';
}

/** Only inspect the current slide. Read geometry after a cheap marker/text match. */
function skipReason(root: HTMLElement): string | null {
  const { skipAd, skipShop, skipLive } = config.video;
  if (skipAd) {
    for (const node of root.querySelectorAll(`${AD_BADGE}, ${AD_MARKER}`)) {
      if (visibleMarker(node.closest('svg') ?? node)) return '广告';
    }
  }
  if (skipShop) {
    for (const cart of root.querySelectorAll(CART)) {
      if (visibleMarker(cart)) return '购物车';
    }
  }
  let hasSponsor = false;
  let hasAction = false;
  for (const node of root.querySelectorAll('button, a, div, span, [aria-label]')) {
    // Ignore large containers rather than repeatedly reading their subtree text.
    const raw = node.childElementCount ? node.getAttribute('aria-label') :
      node.textContent || node.getAttribute('aria-label') || node.getAttribute('title');
    if (!raw || raw.length > 64) continue;
    const text = raw.replace(/[\s\u200b-\u200f\ufeff]+/g, '');
    if (skipAd && text.length <= 24) {
      if (AD_LABEL.test(text) && visibleMarker(node, 120, 48)) return '广告';
      if (/^(推广|赞助|品牌推广)$/.test(text) && visibleMarker(node, 120, 48)) hasSponsor = true;
      if (AD_CTA.test(text) && visibleMarker(node, 220, 64)) hasAction = true;
      if (hasSponsor && hasAction) return '广告';
    }
    if (skipShop && text.includes('购物') && visibleMarker(node, 350, 100)) {
      const context = node.parentElement?.textContent ?? text;
      if (context.length <= 120 && /销量|评价|同款|抢购|已售/.test(context)) return '购物链接';
    }
    if (skipLive && text === '直播中' && !node.closest(LIVE_AVATAR) &&
        visibleMarker(node, 180, 80)) return '直播';
  }
  return null;
}

function busy(): boolean {
  const focus = document.activeElement;
  if (focus?.closest(IGNORE_INPUT) || document.querySelector('#fd-root-box .panel')) return true;
  for (const panel of document.querySelectorAll(SIDEBAR)) {
    const rect = panel.getBoundingClientRect();
    if (!rect.width || !rect.height || rect.right <= 0 || rect.left >= window.innerWidth ||
        rect.bottom <= 0 || rect.top >= window.innerHeight) continue;
    const style = getComputedStyle(panel);
    if (style.visibility !== 'hidden' && style.opacity !== '0') return true;
  }
  return false;
}

function trackDirection(signal: AbortSignal) {
  let upUntil = 0;
  let start: Touch | undefined;
  const options = { capture: true, passive: true, signal };
  const remember = (up: boolean) => {
    // Cover the slowest configurable scan and brief gaps between cards.
    upUntil = up ? performance.now() + 6000 : 0;
  };
  const fromFeed = (e: Event) => e.isTrusted &&
    (!(e.target instanceof Element) || !e.target.closest('#fd-root-box, ' + IGNORE_INPUT));

  window.addEventListener('wheel', (e) => {
    if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    if (fromFeed(e)) remember(e.deltaY < 0);
  }, options);
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (fromFeed(e)) remember(e.key === 'ArrowUp');
  }, options);
  window.addEventListener('touchstart', (e) => {
    start = e.touches.length === 1 && fromFeed(e) ? e.touches[0] : undefined;
  }, options);
  window.addEventListener('touchcancel', () => { start = undefined; }, options);
  window.addEventListener('touchend', (e) => {
    const end = e.changedTouches[0];
    if (!start || !end || end.identifier !== start.identifier) return;
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    start = undefined;
    if (Math.abs(dy) > Math.max(24, Math.abs(dx))) remember(dy > 0);
  }, options);

  return () => {
    const up = performance.now() < upUntil;
    remember(up);
    const key = up ? 'ArrowUp' : 'ArrowDown';
    const keyCode = up ? 38 : 40;
    const focus = document.activeElement;
    const target = focus && !focus.closest('#fd-root-box') ? focus : document.body;
    target.dispatchEvent(new KeyboardEvent('keydown', {
      key, code: key, keyCode, which: keyCode, bubbles: true, cancelable: true,
    }));
  };
}

function watchFeed(player: Readonly<ShallowRef<ActivePlayer | null>>): () => void {
  const controller = new AbortController();
  const navigate = trackDirection(controller.signal);
  let pending: { item: ActivePlayer; reason: string; deadline: number } | null = null;
  let confirmation: number | undefined;
  let nextAllowed = 0;

  const stop = watch(player, (item, _, onCleanup) => {
    if (!item) return;
    if (!isFeedCard(item.root)) {
      window.clearTimeout(confirmation);
      pending = null;
      reportIssue('video.skip', null);
      return;
    }
    if (pending) {
      const previous = pending.item;
      if (previous.key && item.key ? previous.key === item.key : previous.root === item.root) return;
      window.clearTimeout(confirmation);
      if (performance.now() < pending.deadline && config.video.showSkipToast) {
        showToast(`发现${pending.reason}，已跳过`);
      }
      pending = null;
      reportIssue('video.skip', null);
    }

    const { root } = item;
    let timer: number | undefined;
    const observer = new MutationObserver((records) => {
      if (timer !== undefined || pending) return;
      // Player clocks and the comments drawer change constantly.
      if (records.some(({ target }) => {
        const el = target instanceof Element ? target : target.parentElement;
        return !el?.closest(IGNORE_MUTATIONS);
      })) schedule();
    });
    function schedule() {
      if (timer !== undefined || pending) return;
      timer = window.setTimeout(scan, Math.max(config.video.detectInterval, nextAllowed - performance.now()));
    }
    function scan() {
      timer = undefined;
      if (!item || pending || !root.isConnected || !isFeedCard(root)) return;
      const reason = skipReason(root);
      if (!reason || busy() || !isCurrentPlayer(item)) return;
      pending = { item, reason, deadline: performance.now() + CONFIRM_MS };
      nextAllowed = performance.now() + COOLDOWN_MS;
      confirmation = window.setTimeout(() => {
        if (pending?.item !== item) return;
        if (isCurrentPlayer(item)) {
          reportIssue('video.skip', '未能切换视频，已暂停重试当前内容。');
        } else {
          pending = null;
        }
      }, CONFIRM_MS);
      observer.disconnect();
      window.clearInterval(fallback);
      navigate();
    }

    observer.observe(root, {
      childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: ['aria-label', 'data-e2e', 'd'],
    });
    schedule();
    // Recheck a previously hidden marker or a closed drawer, without a hot loop.
    const fallback = window.setInterval(schedule, 4000);
    onCleanup(() => {
      window.clearTimeout(timer);
      window.clearInterval(fallback);
      observer.disconnect();
    });
  }, { immediate: true, flush: 'sync' });

  return () => {
    stop();
    controller.abort();
    window.clearTimeout(confirmation);
    reportIssue('video.skip', null);
    dismissToast();
  };
}

export function startSkipEngine(player: Readonly<ShallowRef<ActivePlayer | null>>): () => void {
  const stop = watch(
    [() => config.enabled, pageVisible, () => config.video.skipAd, () => config.video.skipShop,
      () => config.video.skipLive, () => config.video.detectInterval],
    ([enabled, visible, ads, shop, live], _, onCleanup) => {
      if (enabled && visible && (ads || shop || live)) onCleanup(watchFeed(player));
    },
    { immediate: true, flush: 'sync' },
  );
  const stopToast = watch(() => config.video.showSkipToast, (show) => {
    if (!show) dismissToast();
  });
  return () => {
    stopToast();
    stop();
  };
}
