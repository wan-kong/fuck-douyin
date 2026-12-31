// Keep site-specific hooks here. Never use the whole document as a feed card.
export const ACTIVE_CARD = '[data-e2e="feed-active-video"], .swiper-slide-active';
export const FEED_CARD = '[data-e2e="feed-active-video"], [data-e2e="feed-item"], [data-e2e="feed-video"]';
export const FEED_LIST = '#slidelist, [data-e2e="feed-list"]';
export const SLIDE = '.swiper-slide, .swiper-slide-active';
export const PLAYER = '.xgplayer, [data-e2e="video-player"]';
export const ACTION = '[data-e2e="video-player-digg"], [data-e2e="feed-comment-icon"], [data-e2e="video-play-more"]';
export const VIDEO_ID_ATTRIBUTES = ['data-e2e-vid', 'data-video-id', 'data-aweme-id', 'data-item-id'];
export const SIDEBAR = [
  '[class*="drawer"]', '[class*="sideslip"]', '[class*="UserPanel"]',
  '[data-e2e="comment-list"]', '[data-e2e="comment-input"]', '[role="dialog"]',
].join(', ');
export const IGNORE_INPUT = `input, textarea, select, [role="textbox"], [contenteditable]:not([contenteditable="false"]), ${SIDEBAR}`;
export const IGNORE_MUTATIONS = `xg-controls, .xgplayer-controls, .xg-inner-controls, ${SIDEBAR}`;
export const AD_BADGE = 'path[d^="M9.492 2.004"]';
export const AD_MARKER = '[data-e2e="video-ad"], [data-e2e="ad-label"], [data-e2e="ad-tag"]';
export const CART = '[data-e2e="video-cart-entry"]';
export const LIVE_AVATAR = '[data-e2e="video-avatar"], [data-e2e="feed-follow-icon"]';

// Scope structural fallbacks to the current player's action bar. A link to a
// live room elsewhere on the page (e.g. left navigation's tab-live) is not an
// author's avatar.
export const ACTION_SELECTORS = {
  removeAvatar: [
    'div[data-click-from="click_icon"]:has([data-e2e="video-avatar"], [data-e2e="feed-follow-icon"], [data-e2e="live-avatar"])',
    'div:has(>[data-e2e="video-avatar"])',
    'div:has(>[data-e2e="feed-follow-icon"])',
    `div:has(>a[href*="//live.douyin.com"] img, >div>a[href*="//live.douyin.com"] img):has(~ :is(${ACTION}), ~ div :is(${ACTION}))`,
  // 评论头像也使用 click_icon 和 live-avatar，所有头像规则都要排除评论区。
  ].map((selector) => `${selector}:not(.comment-item-avatar, .comment-item-avatar *, [data-e2e="comment-list"] *)`),
  removeLike: [
    '[data-e2e="video-player-digg"]',
    'div[style*="position: relative"]:has(>[data-e2e="video-player-digg"])',
  ],
  removeShare: ['[data-e2e="video-player-share"]'],
  removeFavorite: ['[data-e2e="video-player-collect"]'],
  removeComment: [
    '[data-e2e="feed-comment-icon"]',
    'div[style*="position: relative"]:has(>[data-e2e="feed-comment-icon"])',
  ],
  removeListen: ['div[aria-describedby]:not(:has([data-e2e])):has(+ [data-e2e="video-play-more"])'],
  removeMore: ['[data-e2e="video-play-more"]'],
};

const HEADER_MENU = '#douyin-header-menuCt pace-island > div';

export const HEADER_ACTION_SELECTORS = {
  hideHeaderRecharge: [
    `${HEADER_MENU} > div:has(.rechargeMountEl, path[d^="M12.8013 19.9762"])`,
  ],
  hideHeaderClient: [
    `${HEADER_MENU} > div:has(a[href*="/download/pc/"], a[download], path[d^="M18 18.75H6V17.25H18V18.75Z"])`,
  ],
  hideHeaderMore: [
    `${HEADER_MENU} > div:has(path[d^="M17 8.75H7V7.25H17V8.75Z"])`,
  ],
  hideHeaderWallpaper: [
    `${HEADER_MENU} > div:has(path[d^="M9.10335 4.79386"])`,
  ],
  hideHeaderNotice: [
    `${HEADER_MENU} > ul:has(path[d^="M11.9998 4.50037"])`,
    `${HEADER_MENU} > ul:not(:has([data-e2e="im-entry"], #pushListBoxId)):has([data-e2e="something-button"])`,
  ],
  hideHeaderMessage: [
    `${HEADER_MENU} > ul:has([data-e2e="im-entry"], #pushListBoxId)`,
  ],
  hideHeaderPost: [
    `${HEADER_MENU} > div:has(path[d^="M11.3487 4.90125"])`,
  ],
  hideHeaderAvatar: [
    `${HEADER_MENU} > div:has(a[href*="/user/self"])`,
  ],
};
