import { watch } from 'vue';
import { config } from '@/config/store';
import { syncStyle } from '@/core/dom';
import { ACTION_SELECTORS, HEADER_ACTION_SELECTORS } from '@/core/selectors';

const STYLE_ID = 'fd-video-actions-style';
const actionKeys = Object.keys(ACTION_SELECTORS) as (keyof typeof ACTION_SELECTORS)[];
const headerActionKeys = Object.keys(HEADER_ACTION_SELECTORS) as (keyof typeof HEADER_ACTION_SELECTORS)[];

export function hasVideoActions(): boolean {
  return actionKeys.some((key) => config.video[key]);
}

function css(): string {
  if (!config.enabled) return '';
  const rules: string[] = [];
  if (config.video.hideHeader) {
    rules.push(':root{--header-height:0px;}', '#douyin-header{display:none!important;}');
  }
  if (config.video.hideNavigation) rules.push('#douyin-navigation{display:none!important;}');
  for (const key of headerActionKeys) {
    if (!config.video[key]) continue;
    for (const selector of HEADER_ACTION_SELECTORS[key]) {
      rules.push(`${selector}{display:none!important;}`);
    }
  }
  for (const key of actionKeys) {
    if (!config.video[key]) continue;
    for (const selector of ACTION_SELECTORS[key]) {
      rules.push(`[data-fd-player] ${selector}{display:none!important;}`);
    }
  }
  return rules.join('\n');
}

export function startVideoActionsEngine(): () => void {
  const stop = watch(css, (text) => syncStyle(STYLE_ID, text), { immediate: true, flush: 'sync' });
  return () => {
    stop();
    syncStyle(STYLE_ID, '');
  };
}
