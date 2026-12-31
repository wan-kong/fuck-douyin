import { effect, signal } from '@preact/signals';
import { config } from '@/config/store';
import { reportIssue } from '@/core/diagnostics';
import { syncStyle } from '@/core/dom';
import { delay, pageVisible } from '@/core/lifecycle';
import { HIDDEN_CLASS, LIVE, LIVE_STYLES } from '@/core/liveSelectors';
import { applyPanel, selectOriginal, type RoomRun } from './live/settings';

const STYLE_ID = 'fd-live-style';
const RETRY_MS = [0, 750, 1500, 3000, 5000];

function css(): string {
  if (!config.enabled) return '';
  return (Object.keys(LIVE_STYLES) as (keyof typeof LIVE_STYLES)[])
    .filter((key) => config.live[key])
    .map((key) => LIVE_STYLES[key])
    .join('\n');
}

/** Watch only live-home links and their immediate containers, not the chat. */
function watchTags(): () => void {
  let links: HTMLAnchorElement[] = [];
  let marked = new Set<Element>();
  function reconcile(): void {
    const next = new Set<Element>();
    for (const link of links) {
      if (!link.isConnected || link.hostname !== location.hostname || link.pathname !== '/') continue;
      if (!link.textContent?.replace(/\s+/g, '').includes('更多直播')) continue;
      const parent = link.parentElement;
      next.add(parent && parent !== document.body && parent.childElementCount === 1 ? parent : link);
    }
    for (const el of marked) if (!next.has(el)) el.classList.remove(HIDDEN_CLASS);
    for (const el of next) if (!el.classList.contains(HIDDEN_CLASS)) el.classList.add(HIDDEN_CLASS);
    marked = next;
  }

  const observer = new MutationObserver(reconcile);
  function discover(): void {
    observer.disconnect();
    links = [...document.querySelectorAll<HTMLAnchorElement>(LIVE.homeLinks)]
      .filter((link) => link.hostname === location.hostname && link.pathname === '/');
    for (const link of links) {
      observer.observe(link, {
        childList: true, subtree: true, characterData: true, attributeFilter: ['href'],
      });
      if (link.parentElement) observer.observe(link.parentElement, { childList: true });
    }
    reconcile();
  }

  discover();
  const timer = window.setInterval(discover, 10_000);
  return () => {
    window.clearInterval(timer);
    observer.disconnect();
    for (const el of marked) el.classList.remove(HIDDEN_CLASS);
  };
}

const TASKS = [
  { id: 'live.quality', key: 'autoHD', group: 'quality', label: '原画', desired: true },
  { id: 'live.message', key: 'blockGiftMsg', group: 'danmaku', label: '送礼信息', desired: false },
  { id: 'live.lottery', key: 'blockGiftMsg', group: 'danmaku', label: '福袋口令', desired: false },
  { id: 'live.advanced', key: 'removeAdvancedDanmaku', group: 'danmaku', label: '高级弹幕', desired: false },
  { id: 'live.gift', key: 'removeGiftAnim', group: 'gift', label: '屏蔽礼物特效', desired: true },
] as const;

type Job = typeof TASKS[number] & { attempts: number; done: boolean; clicks: number };
type Room = { path: string; player: HTMLElement | null };

async function automate(run: RoomRun, jobs: Job[]): Promise<void> {
  // Coalesce synchronous config changes before touching any host controls.
  await Promise.resolve();
  while (run.current()) {
    const pending = jobs.filter((job) => !job.done && job.attempts < RETRY_MS.length);
    if (!pending.length) return;
    const wait = RETRY_MS[Math.min(...pending.map((job) => job.attempts))];
    if (wait && !(await delay(wait, run.signal))) return;
    if (!run.current()) return;

    const quality = pending.find((job) => job.group === 'quality');
    if (quality) await selectOriginal(run, quality);
    for (const group of ['danmaku', 'gift'] as const) {
      const targets = pending.filter((job) => job.group === group);
      if (targets.length) await applyPanel(run, LIVE[group], targets);
    }

    if (!run.current()) return;
    for (const job of pending) {
      job.attempts++;
      if (!job.done && job.attempts === RETRY_MS.length) {
        reportIssue(job.id, `未能确认直播间「${job.label}」设置`);
      }
    }
  }
}

function watchAutomation(): () => void {
  const room = signal<Room | null>(null);
  const jobs: Job[] = TASKS.map((task) => ({ ...task, attempts: 0, clicks: 0, done: false }));
  const enabled = () => config.enabled && pageVisible.value && jobs.some((job) => config.live[job.key]);

  const stopRoom = effect(() => {
    if (!enabled()) return;
    const observer = new MutationObserver(refresh);
    let observedParent: HTMLElement | null = null;
    function refresh(): void {
      const path = location.pathname;
      const players = document.querySelectorAll<HTMLElement>(LIVE.player);
      const player = players.length === 1 ? players[0] : null;
      const parent = player?.parentElement ?? null;
      if (observedParent !== parent) {
        observer.disconnect();
        if (parent) observer.observe(parent, { childList: true });
        observedParent = parent;
      }
      const prev = room.peek();
      if (prev?.path === path && prev.player === player) return;
      room.value = { path, player };
    }
    refresh();
    window.addEventListener('popstate', refresh);
    window.navigation?.addEventListener('currententrychange', refresh);
    // SPA pushState fallback in browsers without the Navigation API. Also
    // handles whole-player subtree replacements and a late first mount.
    const timer = window.setInterval(refresh, 3000);
    return () => {
      window.clearInterval(timer);
      observer.disconnect();
      window.removeEventListener('popstate', refresh);
      window.navigation?.removeEventListener('currententrychange', refresh);
    };
  });

  let previous: Room | null = null;
  const stopJobs = effect(() => {
    const snapshot = room.value;
    const visible = pageVisible.value;
    const isEnabled = config.enabled;
    for (const job of jobs) {
      const flag = config.live[job.key];
      if (snapshot !== previous || !isEnabled || !flag) {
        Object.assign(job, { attempts: 0, clicks: 0, done: false });
        reportIssue(job.id, null);
      }
    }
    previous = snapshot;
    if (!snapshot || !visible || !isEnabled || !jobs.some((job) => config.live[job.key]) ||
        (snapshot.path === '/' && !snapshot.player)) return;
    const controller = new AbortController();
    const { signal: abortSignal } = controller;
    const { path, player } = snapshot;
    const current = () => !abortSignal.aborted && pageVisible.value && config.enabled &&
      location.pathname === path && (!player || player.isConnected);
    const activeJobs = jobs.filter((job) => config.live[job.key]);
    void automate({ signal: abortSignal, player, current }, activeJobs).catch(() => {
      if (current()) reportIssue('live.controls', '直播间控件操作失败');
    });
    return () => {
      controller.abort();
      reportIssue('live.controls', null);
    };
  });

  return () => {
    stopJobs();
    stopRoom();
  };
}

export function startLiveEngine(): () => void {
  const stops = [
    effect(() => syncStyle(STYLE_ID, css())),
    effect(() => {
      if (config.enabled && pageVisible.value && config.live.removeRoomInfoTags) {
        return watchTags();
      }
    }),
    watchAutomation(),
  ];
  return () => {
    for (const stop of stops) stop();
    syncStyle(STYLE_ID, '');
    for (const task of TASKS) reportIssue(task.id, null);
  };
}
