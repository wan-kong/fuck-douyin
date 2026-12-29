import { shallowRef, watch } from 'vue';
import { config } from '@/config/store';
import { pageVisible } from './lifecycle';
import { ACTION, ACTIVE_CARD, FEED_CARD, FEED_LIST, PLAYER, SIDEBAR, SLIDE, VIDEO_ID_ATTRIBUTES } from './selectors';

export interface ActivePlayer {
  root: HTMLElement;
  video: HTMLVideoElement | null;
  key: string;
}

function playerRoot(video: HTMLVideoElement): HTMLElement | null {
  const card = video.closest<HTMLElement>(FEED_CARD) ?? video.closest<HTMLElement>(SLIDE);
  if (card) return card;

  // Some players render the action bar as a sibling of the media container.
  // Stop at the first shared wrapper and never climb into a list of videos.
  const player = video.closest<HTMLElement>(PLAYER) ?? video.closest<HTMLElement>('.xgplayer-container');
  let node = player ?? video.parentElement;
  for (let depth = 0; depth < 4 && node && node !== document.body; depth++) {
    if (node.matches(`#root, #app, main, ${FEED_LIST}`) || node.querySelectorAll('video').length > 1) break;
    if (node.querySelector(ACTION)) return node;
    node = node.parentElement;
  }
  return player;
}

function playerKey(root: HTMLElement, video: HTMLVideoElement | null): string {
  for (const attr of VIDEO_ID_ATTRIBUTES) {
    const id = root.getAttribute(attr) || video?.getAttribute(attr);
    if (id) return id;
  }
  return video?.currentSrc || video?.src ||
    root.querySelector<HTMLAnchorElement>('a[href*="/video/"], a[href*="//live.douyin.com/"]')?.href || '';
}

function visibleArea(el: HTMLElement): number {
  const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
  const w = Math.min(right, window.innerWidth) - Math.max(left, 0);
  const h = Math.min(bottom, window.innerHeight) - Math.max(top, 0);
  if (w < 100 || h < 100 || h < Math.min(height, window.innerHeight) * 0.6 ||
      w < Math.min(width, window.innerWidth) * 0.5) return 0;
  const style = getComputedStyle(el);
  return style.visibility === 'hidden' || style.opacity === '0' ? 0 : w * h;
}

export function findActivePlayer(): ActivePlayer | null {
  let best: ActivePlayer | null = null;
  let bestScore = 0;
  function consider(root: HTMLElement, video: HTMLVideoElement | null, area: number) {
    if (root.closest(SIDEBAR) || root.closest('[aria-hidden="true"], [hidden]')) return;
    if (!area) return;
    const priority = root.matches(ACTIVE_CARD) ? 2 : video && !video.paused ? 1 : 0;
    const score = priority * window.innerWidth * window.innerHeight + area;
    if (score > bestScore) {
      best = { root, video, key: playerKey(root, video) };
      bestScore = score;
    }
  }
  for (const video of document.querySelectorAll('video')) {
    const area = visibleArea(video);
    if (!area || video.closest(SIDEBAR)) continue;
    const root = playerRoot(video);
    if (root) consider(root, video, area);
  }
  // Live promos and ads can have an active slide before a <video> is attached.
  for (const root of document.querySelectorAll<HTMLElement>(ACTIVE_CARD)) {
    if (!root.querySelector('video') && isFeedCard(root)) consider(root, null, visibleArea(root));
  }
  return best;
}

export function isFeedCard(root: HTMLElement): boolean {
  if (/^\/(search|user|video|note)(\/|$)/.test(location.pathname)) return false;
  return root.matches(FEED_CARD) || !!root.closest(FEED_LIST) ||
    (location.pathname === '/' && !!root.querySelector(ACTION));
}

function samePlayer(a: ActivePlayer | null, b: ActivePlayer | null): boolean {
  return a?.root === b?.root && a?.video === b?.video && a?.key === b?.key;
}

export function isCurrentPlayer(player: ActivePlayer): boolean {
  return config.enabled && pageVisible.value && player.root.isConnected && samePlayer(player, findActivePlayer());
}

export function trackPlayer(needed: () => boolean) {
  const player = shallowRef<ActivePlayer | null>(null);
  const stop = watch(
    () => config.enabled && pageVisible.value && needed(),
    (enabled, _, onCleanup) => {
      if (!enabled) return;
      const controller = new AbortController();
      const options = { capture: true, signal: controller.signal };
      const observer = new MutationObserver(schedule);
      let timer: number | undefined;

      function refresh() {
        timer = undefined;
        const next = findActivePlayer();
        if (samePlayer(player.value, next)) return;
        observer.disconnect();
        player.value?.root.removeAttribute('data-fd-player');
        if (next) {
          next.root.setAttribute('data-fd-player', '');
          observer.observe(next.root, {
            subtree: true, attributes: true,
            attributeFilter: ['src', 'data-e2e', 'aria-hidden', ...VIDEO_ID_ATTRIBUTES],
          });
          if (next.root.parentElement) observer.observe(next.root.parentElement, { childList: true });
        }
        player.value = next;
      }

      function schedule() {
        if (timer === undefined) timer = window.setTimeout(refresh, 80);
      }

      for (const event of ['play', 'loadedmetadata', 'emptied', 'scrollend']) {
        document.addEventListener(event, schedule, options);
      }
      document.addEventListener('transitionend', (event) => {
        if (event.propertyName === 'transform' && event.target instanceof Element &&
            event.target.matches(`.swiper-wrapper, ${FEED_LIST}, ${FEED_CARD}, ${SLIDE}`)) schedule();
      }, options);
      window.addEventListener('popstate', schedule, options);
      window.addEventListener('resize', schedule, options);
      // Covers silent SPA replacements and slides without media events.
      const fallback = window.setInterval(schedule, 3000);
      refresh();
      onCleanup(() => {
        controller.abort();
        observer.disconnect();
        window.clearInterval(fallback);
        window.clearTimeout(timer);
        player.value?.root.removeAttribute('data-fd-player');
        player.value = null;
      });
    },
    { immediate: true, flush: 'sync' },
  );
  return { player, stop };
}
