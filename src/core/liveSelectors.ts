// Keep the site's generated class names together with their semantic hooks.
export const LIVE = {
  player: '.F5Mbv3g1',
  controls: 'div.douyin-player-controls-right',
  quality: '.tmNdnn5Q',
  danmaku: { button: '[data-e2e="danmaku-setting-icon"]', panel: '.UMXOdhRc' },
  gift: { button: '[data-e2e="gift-setting"]', panel: '.BMrAdi9a' },
  toggle: '.dNuSIvAp, [role="switch"], input[type="checkbox"]',
  checkedClass: 'SpsbqNUm',
  homeLinks: [
    'a[href="/"]', 'a[href^="/?"]', 'a[href^="/#"]',
    'a[href^="//live.douyin.com"]', 'a[href^="https://live.douyin.com"]',
    'a[href^="http://live.douyin.com"]',
  ].join(','),
} as const;

export const HIDDEN_CLASS = 'fd-live-hidden';

export const LIVE_STYLES = {
  removeGiftBar: '#BottomLayout{display:none!important;}.xg-inner-controls{bottom:8px!important;}',
  removeGiftAnim: '#flutterLike,.VLPIYL3T,.gpFFz2G_{display:none!important;}',
  removeAdvancedDanmaku:
    '.YqmICJp1,.webcast-chatroom___bottom-message{opacity:0!important;}' +
    '.Mv2estbj,.Y0sC3Fms,.ZUGMpBcb{display:none!important;}',
  removeRoomInfoTags: `.${HIDDEN_CLASS},#room_info_bar{display:none!important;}`,
} as const;
