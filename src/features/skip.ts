/**
 * Auto-skip engine for the recommend feed.
 *
 * Detection only considers markers that are fully visible in the left 2/3 of
 * the viewport. This avoids Douyin's virtual-list offscreen/next-item DOM from
 * being mistaken for the currently playing video.
 */

import { config } from '@/config/store';
import { showToast } from './toast';

const DEFAULT_DETECT_INTERVAL_MS = 500;
const MIN_DETECT_INTERVAL_MS = 100;
const MAX_DETECT_INTERVAL_MS = 5000;
const COOLDOWN_MS = 1000;
const AD_LABEL_MAX_WIDTH = 120;
const AD_LABEL_MAX_HEIGHT = 48;
const AD_CTA_MAX_WIDTH = 220;
const AD_CTA_MAX_HEIGHT = 64;
const AD_CTA_MAX_TEXT_LENGTH = 24;
const AD_LABEL_RE = /(^|[·|｜/\\\-【[(（])(?:广告|品牌广告)([·|｜/\\\-】\])）]|$)/;
const AD_CTA_RE = /推广|赞助|立即(了解|查看|领取|体验|下载|预约|咨询|购买)|去看看|查看详情|了解详情/;
/**
 * Some ads render the "广告" badge as an SVG glyph instead of text, so the
 * text scan above can't see them. This is the leading vector signature of that
 * glyph's `<path d="…">` — stable across ads (it's the same baked-in artwork).
 */
const AD_BADGE_PATH_PREFIX = 'M9.492 2.004';

let isSkipping = false;
let timer: number | undefined;
let skipUpUntil = 0;

function detectInterval(): number {
  const value = config.video.detectInterval;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_DETECT_INTERVAL_MS;
  }
  return Math.min(Math.max(value, MIN_DETECT_INTERVAL_MS), MAX_DETECT_INTERVAL_MS);
}

function isFeedHost(): boolean {
  return location.hostname === 'www.douyin.com' || location.hostname === 'douyin.com';
}

// Keep the direction through the next scan, but don't send a later autoplay
// back to the previous video after the user has stopped scrolling.
function rememberDirection(up: boolean): void {
  skipUpUntil = up ? performance.now() + MAX_DETECT_INTERVAL_MS + COOLDOWN_MS : 0;
}

function isFeedInput(event: Event): boolean {
  if (!event.isTrusted || !config.enabled) return false;
  const target = event.target;
  if (!(target instanceof Element)) return true;
  if (target instanceof HTMLElement && target.isContentEditable) return false;
  return !target.closest('#fd-root-box, input, textarea, select') && !isInSidebar(target);
}

function trackFeedDirection(): void {
  const options = { capture: true, passive: true };
  window.addEventListener('wheel', (event) => {
    if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    if (isFeedInput(event)) rememberDirection(event.deltaY < 0);
  }, options);

  window.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (isFeedInput(event)) rememberDirection(event.key === 'ArrowUp');
  }, options);

  let start: Touch | undefined;
  window.addEventListener('touchstart', (event) => {
    start = event.touches.length === 1 && isFeedInput(event) ? event.touches[0] : undefined;
  }, options);
  window.addEventListener('touchcancel', () => {
    start = undefined;
  }, options);
  window.addEventListener('touchend', (event) => {
    const end = event.changedTouches[0];
    if (!start || !end || end.identifier !== start.identifier) return;
    const dx = end.clientX - start.clientX;
    const dy = end.clientY - start.clientY;
    start = undefined;
    // Pulling the video down reveals the previous item.
    if (Math.abs(dy) > Math.max(24, Math.abs(dx))) rememberDirection(dy > 0);
  }, options);
}

function simulateFeedNavigation(): void {
  const up = performance.now() < skipUpUntil;
  const key = up ? 'ArrowUp' : 'ArrowDown';
  const keyCode = up ? 38 : 40;
  // Consecutive skippable items should keep moving in the same direction.
  rememberDirection(up);
  const target = document.activeElement instanceof HTMLElement
    ? document.activeElement
    : document.body || document.documentElement || document;

  target.dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      code: key,
      keyCode,
      which: keyCode,
      bubbles: true,
      cancelable: true,
    }),
  );
}

function normalizeText(text: string): string {
  return text.replace(/[\s\u200b-\u200f\ufeff]+/g, '');
}

function elementText(el: HTMLElement): string {
  return (
    el.innerText ||
    el.textContent ||
    el.getAttribute('aria-label') ||
    el.getAttribute('title') ||
    ''
  ).trim();
}

function isCompact(el: HTMLElement, maxWidth: number, maxHeight: number): boolean {
  return el.offsetWidth < maxWidth && el.offsetHeight < maxHeight;
}

function executeSkip(): void {
  if (isSkipping) return;

  isSkipping = true;
  simulateFeedNavigation();
  window.setTimeout(() => {
    isSkipping = false;
  }, COOLDOWN_MS);
}

/**
 * The strict `top >= 0 && bottom <= viewport` check is deliberate: Douyin keeps
 * next/previous videos mounted in a virtual list, so partial intersection is
 * not enough to mean "current video".
 */
function rectInViewport(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  const windowHeight = window.innerHeight || document.documentElement.clientHeight;
  const windowWidth = window.innerWidth || document.documentElement.clientWidth;
  return (
    rect.top >= 0 &&
    rect.bottom <= windowHeight &&
    rect.left < windowWidth * 0.66 &&
    rect.width > 10 &&
    rect.height > 10
  );
}

function isElementInViewport(el: Element | null): boolean {
  // Guard to HTMLElement so callers passing text/comment nodes are filtered;
  // SVG-element callers use rectInViewport directly.
  if (!(el instanceof HTMLElement)) return false;
  return rectInViewport(el);
}

function isInSidebar(el: Element): boolean {
  return !!(
    el.closest('[class*="drawer"]') ||
    el.closest('[class*="sideslip"]') ||
    el.closest('[class*="UserPanel"]')
  );
}

function checkAdBadge(): boolean {
  for (const path of document.querySelectorAll<SVGPathElement>(
    `path[d^="${AD_BADGE_PATH_PREFIX}"]`,
  )) {
    const svg = path.closest('svg');
    if (!svg || !rectInViewport(svg) || isInSidebar(svg)) continue;

    showToast('发现广告，已跳过');
    executeSkip();
    return true;
  }

  return false;
}

function checkAd(): boolean {
  if (!config.video.skipAd) return false;

  if (checkAdBadge()) return true;

  for (const el of document.querySelectorAll<HTMLElement>('button, a, div, span')) {
    if (!isElementInViewport(el) || isInSidebar(el)) continue;

    const text = elementText(el);
    if (!text) continue;

    const cleanText = normalizeText(text);
    if (
      cleanText.length <= AD_CTA_MAX_TEXT_LENGTH &&
      AD_LABEL_RE.test(cleanText) &&
      isCompact(el, AD_LABEL_MAX_WIDTH, AD_LABEL_MAX_HEIGHT)
    ) {
      showToast('发现广告，已跳过');
      executeSkip();
      return true;
    }

    if (
      AD_CTA_RE.test(cleanText) &&
      cleanText.length < AD_CTA_MAX_TEXT_LENGTH &&
      isCompact(el, AD_CTA_MAX_WIDTH, AD_CTA_MAX_HEIGHT)
    ) {
      showToast('发现广告，已跳过');
      executeSkip();
      return true;
    }
  }

  return false;
}

function checkShop(): boolean {
  if (!config.video.skipShop) return false;

  const cart = document.querySelector('[data-e2e="video-cart-entry"]');
  if (cart && isElementInViewport(cart)) {
    showToast('发现购物车，已跳过');
    executeSkip();
    return true;
  }

  const matches = document.evaluate(
    "//*[contains(text(), '购物')]",
    document,
    null,
    XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
    null,
  );

  for (let i = 0; i < matches.snapshotLength; i++) {
    const el = matches.snapshotItem(i) as HTMLElement | null;
    if (!el || !isElementInViewport(el) || el.offsetParent === null) continue;

    const text = el.innerText.trim();
    const parentText = el.parentElement?.innerText.trim() ?? '';
    if (text.includes('车') || parentText.includes('车')) continue;

    const combinedText = `${text} ${parentText}`;
    const looksLikeProduct =
      combinedText.includes('|') ||
      combinedText.includes('销量') ||
      combinedText.includes('评价') ||
      combinedText.includes('同款') ||
      combinedText.includes('推荐') ||
      combinedText.includes('抢购');

    if (looksLikeProduct && el.offsetWidth < 350 && el.offsetHeight < 100) {
      showToast('发现购物链接，已跳过');
      executeSkip();
      return true;
    }
  }

  return false;
}

function checkLive(): boolean {
  if (!config.video.skipLive) return false;

  const matches = document.evaluate(
    "//*[text()='直播中']",
    document,
    null,
    XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
    null,
  );

  for (let i = 0; i < matches.snapshotLength; i++) {
    const el = matches.snapshotItem(i) as HTMLElement | null;
    if (!el || !isElementInViewport(el) || el.offsetParent === null) continue;

    showToast('发现直播，已跳过');
    executeSkip();
    return true;
  }

  return false;
}

function scan(): void {
  if (isSkipping || !config.enabled) return;

  if (checkAd()) return;
  if (checkShop()) return;
  checkLive();
}

function runLoop(): void {
  scan();
  timer = window.setTimeout(runLoop, detectInterval());
}

function startLoop(): void {
  if (timer !== undefined) return;
  trackFeedDirection();
  runLoop();
}

export function startSkipEngine(): void {
  if (!isFeedHost()) return;
  if (document.body) {
    startLoop();
    return;
  }

  window.addEventListener('DOMContentLoaded', startLoop, { once: true });
}
