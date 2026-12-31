/**
 * Declarative config schema.
 *
 * The whole config UI is rendered from this schema, and the persisted config
 * shape is derived from it. To add a feature, add one item here: a row appears
 * in the panel and a typed, persisted, defaulted flag appears in the store.
 *
 * Note: this file describes *what* is configurable, not *how* it is applied to
 * the Douyin DOM. Feature logic lives elsewhere and reads `config[group][key]`.
 */

interface ItemBase {
  /** Stable key, unique within its group. Persisted, never rename casually. */
  key: string;
  /** Row title shown to the user. */
  label: string;
  /** Compact label used in 2-column chip grids. */
  shortLabel?: string;
  /** One-line explanation under the title. */
  desc: string;
  /** remixicon component name, resolved in the panel. */
  icon: string;
  /** Optional section id within the group. */
  section?: string;
  disabled?: boolean;
  disabledReason?: string;
}

export interface ConfigSection {
  id: string;
  title: string;
  /** 'grid' renders compact 2-column chips; defaults to 'list'. */
  layout?: 'list' | 'grid';
  /** Whether the section starts expanded. Defaults to true. */
  defaultOpen?: boolean;
  /** Group boolean key that makes this section redundant when enabled. */
  disabledWhen?: string;
  disabledReason?: string;
}

export type ConfigItem = ItemBase & (
  | { type?: 'boolean'; default: boolean }
  | { type: 'number'; default: number; min: number; max: number; step: number; unit?: string }
);

interface GroupDefinition {
  id: string;
  /** Tab label. */
  title: string;
  /** Short tab description, shown in the panel header when active. */
  subtitle: string;
  /** remixicon component name for the tab. */
  icon: string;
  sections?: readonly ConfigSection[];
  items: readonly ConfigItem[];
}

export const SCHEMA = [
  {
    id: 'video',
    title: '视频',
    subtitle: '净化与增强短视频播放器',
    icon: 'RiPlayCircleLine',
    sections: [
      { id: 'playback', title: '播放与跳过', layout: 'list', defaultOpen: true },
      { id: 'layout', title: '页面布局', layout: 'list', defaultOpen: true },
      {
        id: 'header',
        title: '顶部栏按钮',
        layout: 'grid',
        defaultOpen: false,
        disabledWhen: 'hideHeader',
        disabledReason: '顶部栏已隐藏',
      },
      { id: 'sidebar', title: '播放器侧栏', layout: 'grid', defaultOpen: false },
    ],
    items: [
      {
        key: 'skipAd',
        section: 'playback',
        label: '自动跳过广告',
        desc: '沿当前浏览方向跳过信息流广告',
        default: true,
        icon: 'RiSpam2Line',
      },
      {
        key: 'skipLive',
        section: 'playback',
        label: '自动跳过直播',
        desc: '沿当前浏览方向跳过直播卡片',
        default: true,
        icon: 'RiLiveLine',
      },
      {
        key: 'skipShop',
        section: 'playback',
        label: '自动跳过购物',
        desc: '沿当前浏览方向跳过购物 / 带货内容',
        default: false,
        icon: 'RiShoppingCart2Line',
      },
      {
        key: 'showSkipToast',
        section: 'playback',
        label: '显示跳过提示',
        desc: '自动跳过内容时显示简短提示',
        default: true,
        icon: 'RiChat3Line',
      },
      {
        key: 'autoHD',
        section: 'playback',
        label: '自动最高清晰度',
        desc: '播放时自动切换到最高画质',
        default: true,
        icon: 'RiHdLine',
      },
      {
        key: 'detectInterval',
        section: 'playback',
        type: 'number',
        label: '检测间隔',
        desc: '广告 / 直播 / 购物检测频率',
        default: 500,
        min: 100,
        max: 5000,
        step: 50,
        unit: 'ms',
        icon: 'RiRefreshLine',
      },
      {
        key: 'hideHeader',
        section: 'layout',
        label: '隐藏顶部栏',
        desc: '隐藏页面顶部栏，并释放其占用的 56px 高度',
        default: false,
        icon: 'RiFullscreenLine',
      },
      {
        key: 'hideNavigation',
        section: 'layout',
        label: '隐藏导航栏',
        desc: '隐藏页面左侧导航栏',
        default: false,
        icon: 'RiSpam2Line',
      },
      {
        key: 'hideHeaderRecharge',
        section: 'header',
        label: '隐藏充钻石按钮',
        shortLabel: '充钻石',
        desc: '隐藏顶部栏右侧的“充钻石”入口',
        default: false,
        icon: 'RiVipDiamondLine',
      },
      {
        key: 'hideHeaderClient',
        section: 'header',
        label: '隐藏客户端按钮',
        shortLabel: '客户端',
        desc: '隐藏顶部栏右侧的“客户端”下载入口',
        default: false,
        icon: 'RiDownloadLine',
      },
      {
        key: 'hideHeaderMore',
        section: 'header',
        label: '隐藏顶部更多按钮',
        shortLabel: '更多',
        desc: '隐藏窄屏时顶部栏折叠出的“更多”入口',
        default: false,
        icon: 'RiMoreLine',
      },
      {
        key: 'hideHeaderWallpaper',
        section: 'header',
        label: '隐藏壁纸按钮',
        shortLabel: '壁纸',
        desc: '隐藏顶部栏右侧的“壁纸”入口',
        default: false,
        icon: 'RiSparkling2Line',
      },
      {
        key: 'hideHeaderNotice',
        section: 'header',
        label: '隐藏通知按钮',
        shortLabel: '通知',
        desc: '隐藏顶部栏右侧的“通知”入口',
        default: false,
        icon: 'RiNotification3Line',
      },
      {
        key: 'hideHeaderMessage',
        section: 'header',
        label: '隐藏消息按钮',
        shortLabel: '消息',
        desc: '隐藏顶部栏右侧的“消息”入口',
        default: false,
        icon: 'RiChat3Line',
      },
      {
        key: 'hideHeaderPost',
        section: 'header',
        label: '隐藏投稿按钮',
        shortLabel: '投稿',
        desc: '隐藏顶部栏右侧的“投稿”入口',
        default: false,
        icon: 'RiAddBoxLine',
      },
      {
        key: 'hideHeaderAvatar',
        section: 'header',
        label: '隐藏顶部头像',
        shortLabel: '顶部头像',
        desc: '隐藏顶部栏右侧的个人头像入口',
        default: false,
        icon: 'RiUserLine',
      },
      {
        key: 'removeAvatar',
        section: 'sidebar',
        label: '隐藏用户头像',
        shortLabel: '用户头像',
        desc: '移除播放器侧边的头像与关注入口',
        default: false,
        icon: 'RiUserLine',
      },
      {
        key: 'removeLike',
        section: 'sidebar',
        label: '隐藏点赞按钮',
        shortLabel: '点赞',
        desc: '移除播放器侧边的点赞入口',
        default: false,
        icon: 'RiHeartLine',
      },
      {
        key: 'removeShare',
        section: 'sidebar',
        label: '隐藏分享按钮',
        shortLabel: '分享',
        desc: '移除播放器侧边的分享入口',
        default: false,
        icon: 'RiShareForwardLine',
      },
      {
        key: 'removeFavorite',
        section: 'sidebar',
        label: '隐藏收藏按钮',
        shortLabel: '收藏',
        desc: '移除播放器侧边的收藏入口',
        default: false,
        icon: 'RiStarLine',
      },
      {
        key: 'removeComment',
        section: 'sidebar',
        label: '隐藏评论入口',
        shortLabel: '评论',
        desc: '移除播放器侧边的评论入口',
        default: false,
        icon: 'RiChat3Line',
      },
      {
        key: 'removeListen',
        section: 'sidebar',
        label: '隐藏听抖音/看相关',
        shortLabel: '听抖音/看相关',
        desc: '移除播放器侧边的“听抖音/看相关”入口',
        default: false,
        icon: 'RiHeadphoneLine',
      },
      {
        key: 'removeMore',
        section: 'sidebar',
        label: '隐藏更多按钮',
        shortLabel: '更多',
        desc: '移除播放器侧边的“…”更多菜单入口',
        default: false,
        icon: 'RiMoreLine',
      },
    ],
  },
  {
    id: 'live',
    title: '直播',
    subtitle: '净化直播间，沉浸看播',
    icon: 'RiLiveLine',
    items: [
      {
        key: 'removeGiftBar',
        label: '移除礼物滚动条',
        desc: '隐藏顶部滚动的礼物横幅',
        default: true,
        icon: 'RiGiftLine',
      },
      {
        key: 'removeGiftAnim',
        label: '移除礼物动画',
        desc: '屏蔽全屏礼物特效与连击动画',
        default: true,
        icon: 'RiSparkling2Line',
      },
      {
        key: 'autoHD',
        label: '自动最高清晰度',
        desc: '进入直播间自动切换最高画质',
        default: true,
        icon: 'RiHdLine',
      },
      {
        key: 'removeAdvancedDanmaku',
        label: '移除高级弹幕',
        desc: '屏蔽彩色 / 特效 / 付费弹幕',
        default: true,
        icon: 'RiChatOffLine',
      },
      {
        key: 'removeRoomInfoTags',
        label: '移除直播间标签',
        desc: '隐藏顶部信息栏与“更多直播”等入口',
        default: true,
        icon: 'RiSpam2Line',
      },
      {
        key: 'blockGiftMsg',
        label: '自动屏蔽送礼信息',
        desc: '自动开启“屏蔽送礼信息”设置',
        default: true,
        icon: 'RiShieldCheckLine',
      },
      {
        key: 'cinemaMode',
        label: '沉浸式影院模式',
        desc: '暂未启用：直播 DOM 范围过大，待稳定选择器',
        default: false,
        icon: 'RiFullscreenLine',
        disabled: true,
        disabledReason: '待稳定选择器',
      },
    ],
  },
] as const satisfies readonly GroupDefinition[];

type Group = (typeof SCHEMA)[number];
export type GroupId = Group['id'];
export type ConfigGroup = GroupDefinition & { id: GroupId };
export type ConfigValue = boolean | number;
export type GroupConfig<G extends GroupId> = {
  [I in Extract<Group, { id: G }>['items'][number] as I['key']]:
    I extends { type: 'number' } ? number : boolean;
};
export type AppConfig = { enabled: boolean } & { [G in GroupId]: GroupConfig<G> };

/** Numeric limits and step apply to both persisted values and manual input. */
export function normalizeValue(item: ConfigItem, value: unknown): ConfigValue {
  if (item.disabled) return item.default;
  if (item.type !== 'number') return typeof value === 'boolean' ? value : item.default;
  if (typeof value !== 'number' || !Number.isFinite(value)) return item.default;
  const rounded = item.min + Math.round((value - item.min) / item.step) * item.step;
  return Math.min(item.max, Math.max(item.min, rounded));
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
}

/** Rebuild only schema-known fields, including defaults for newly added items. */
export function normalizeConfig(raw: unknown): AppConfig {
  const stored = asRecord(raw);
  const config = { enabled: typeof stored.enabled === 'boolean' ? stored.enabled : true } as AppConfig;
  for (const { id, items } of SCHEMA) {
    const group = asRecord(stored[id]);
    const values: Record<string, ConfigValue> = {};
    for (const item of items) values[item.key] = normalizeValue(item, group[item.key]);
    Object.assign(config, { [id]: values });
  }
  return config;
}

export function createDefaultConfig(): AppConfig {
  return normalizeConfig(null);
}
