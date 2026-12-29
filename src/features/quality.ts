import { watch, type ShallowRef } from 'vue';
import { config } from '@/config/store';
import { reportIssue } from '@/core/diagnostics';
import { delay, pageVisible } from '@/core/lifecycle';
import { isCurrentPlayer, type ActivePlayer } from '@/core/player';
import { bestQualityOption, findQualityTrigger, qualityRank } from '@/core/qualitySelectors';

const ISSUE = 'video.autoHD';
const RETRY_DELAYS = [0, 300, 600, 1200, 2400, 4000];
const MENU_DELAY_MS = 300;
const VERIFY_DELAY_MS = 500;

function pointer(node: HTMLElement, type: string): void {
  const EventClass = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
  const options: PointerEventInit = {
    bubbles: true,
    cancelable: true,
    view: window,
    pointerId: 1,
    width: 1,
    height: 1,
    isPrimary: true,
    pointerType: 'mouse',
  };
  node.dispatchEvent(new EventClass(type, options));
}

/** One cancellable run per active video, including late-loading controls. */
async function selectQuality(active: ActivePlayer, signal: AbortSignal): Promise<void> {
  const { root } = active;
  const current = () => !signal.aborted && isCurrentPlayer(active);
  let failure = '';
  let requested = 0;

  for (const wait of RETRY_DELAYS) {
    if (wait && !(await delay(wait, signal))) return;
    if (!current()) return;

    const trigger = findQualityTrigger(root);
    if (!trigger) {
      failure = '未找到视频画质按钮';
      continue;
    }
    const before = qualityRank(trigger) ?? 0;
    if (before === Infinity || (requested && before >= requested)) return;

    const closeMenu = () => {
      if (!root.contains(trigger) || !isCurrentPlayer(active)) return;
      pointer(trigger, 'pointerout');
      pointer(trigger, 'pointerleave');
      pointer(root.querySelector<HTMLElement>('.xgplayer-container') ?? root, 'pointermove');
    };
    signal.addEventListener('abort', closeMenu, { once: true });
    try {
      pointer(trigger, 'pointerover');
      if (signal.aborted) return;
      pointer(trigger, 'pointerenter');
      // Give slower menus more time to mount on later attempts.
      if (!(await delay(Math.min(MENU_DELAY_MS + wait, 1200), signal)) || !current()) return;
      if (!root.contains(trigger)) {
        failure = '视频画质按钮已变更';
        continue;
      }

      const best = bestQualityOption(root, trigger);
      if (!best) {
        if (before >= 2160) return;
        failure = '未找到可用的视频画质选项';
        continue;
      }
      if (best.rank <= (qualityRank(trigger) ?? before)) return;

      requested = best.rank;
      for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
        if (signal.aborted || !best.node.isConnected) break;
        pointer(best.node, type);
      }
      if (!current()) return;
      if (root.contains(trigger) && best.node.isConnected && qualityRank(best.node) === requested) {
        best.node.click();
      }
    } finally {
      signal.removeEventListener('abort', closeMenu);
      if (!signal.aborted) closeMenu();
    }

    // A dispatched click alone does not mean the player accepted the change.
    if (!(await delay(VERIFY_DELAY_MS, signal)) || !current()) return;
    const updated = findQualityTrigger(root);
    if (updated && (qualityRank(updated) ?? 0) >= requested) return;
    failure = '未能确认视频画质切换';
  }

  if (current()) reportIssue(ISSUE, failure);
}

export function startQualityEngine(player: Readonly<ShallowRef<ActivePlayer | null>>): () => void {
  return watch(
    () => config.enabled && config.video.autoHD && pageVisible.value ? player.value : null,
    (active, _, onCleanup) => {
      if (!active?.video) return;
      const controller = new AbortController();
      onCleanup(() => {
        controller.abort();
        reportIssue(ISSUE, null);
      });
      void selectQuality(active, controller.signal).catch(() => {
        if (!controller.signal.aborted) reportIssue(ISSUE, '视频画质设置失败');
      });
    },
    { immediate: true, flush: 'sync' },
  );
}
