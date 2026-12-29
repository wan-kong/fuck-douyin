import { LIVE } from '@/core/liveSelectors';
import { delay } from '@/core/lifecycle';

export interface RoomRun {
  player: HTMLElement | null;
  signal: AbortSignal;
  current: () => boolean;
}

export interface Target {
  label: string;
  desired: boolean;
  done: boolean;
  clicks: number;
}

// Prefer the current player. A popover rendered via a portal must be unique
// and must not belong to another player.
function findControl(player: HTMLElement | null, selector: string): HTMLElement | null {
  let nodes = player?.querySelectorAll<HTMLElement>(selector);
  if (!nodes?.length) nodes = document.querySelectorAll<HTMLElement>(selector);
  if (nodes.length !== 1) return null;
  const element = nodes[0];
  const owner = element.closest(LIVE.player);
  return !owner || owner === player ? element : null;
}

function disabled(el: HTMLElement): boolean {
  return !!el.closest('[aria-disabled="true"], :disabled, [inert]') ||
    !!el.querySelector('input:disabled');
}

function selectedQuality(option: HTMLElement): string | null {
  return option.getAttribute('aria-selected') ?? option.getAttribute('aria-checked')
    ?? option.getAttribute('aria-pressed');
}

export async function selectOriginal(run: RoomRun, target: Target): Promise<void> {
  const controls = findControl(run.player, LIVE.controls);
  if (!controls) return;
  const choices = [...controls.querySelectorAll<HTMLElement>(LIVE.quality)]
    .filter((el) => text(el).includes('原画') && !/解锁|开通|付费/.test(text(el)));
  if (choices.length !== 1 || disabled(choices[0])) return;

  const option = choices[0];
  const selected = selectedQuality(option);
  if (selected === 'true') target.done = true;
  else if ((selected === null || selected === 'false') && target.clicks < 2 && run.current()) {
    target.clicks++;
    option.click();
    // Some player versions expose a one-way command without a selection
    // indicator. Do not issue it repeatedly in the absence of feedback.
    if (!run.current()) return;
    if (selected === null) target.done = true;
    else if (await delay(350, run.signal) && run.current() && option.isConnected) {
      target.done = selectedQuality(option) === 'true';
    }
  }
}

function text(el: Element): string {
  return el.textContent?.replace(/\s+/g, '') ?? '';
}

function findToggle(panel: HTMLElement, label: string): HTMLElement | null {
  for (const el of panel.querySelectorAll('*')) {
    if (el.childElementCount || text(el) !== label) continue;
    for (let row = el.parentElement; row && row !== panel; row = row.parentElement) {
      const switches = row.querySelectorAll<HTMLElement>(LIVE.toggle);
      if (!switches.length) continue;
      // A switch wrapper and its nested input represent one control. Never
      // guess between sibling switches when a row has not finished rendering.
      const first = switches[0];
      if (![...switches].every((item) => first.contains(item))) return null;
      // A missing switch must not cause us to walk up into an adjacent row.
      for (const other of row.querySelectorAll('*')) {
        if (other !== el && !other.childElementCount && !first.contains(other) && text(other)) return null;
      }
      return first;
    }
  }
  return null;
}

function readSwitch(el: HTMLElement): boolean | undefined {
  const aria = el.getAttribute('aria-checked')
    ?? el.querySelector('[aria-checked]')?.getAttribute('aria-checked');
  if (aria != null) return aria === 'true' ? true : aria === 'false' ? false : undefined;
  const input = el instanceof HTMLInputElement
    ? el : el.querySelector<HTMLInputElement>('input[type="checkbox"]');
  if (input) return input.indeterminate ? undefined : input.checked;
  const state = el.getAttribute('data-state')
    ?? el.querySelector('[data-state]')?.getAttribute('data-state');
  if (state === 'checked' || state === 'on' || state === 'open') return true;
  if (state === 'unchecked' || state === 'off' || state === 'closed') return false;
  // The site's positive class is a signal. Its absence alone proves nothing.
  return el.classList.contains(LIVE.checkedClass) ? true : undefined;
}

function mouse(el: EventTarget, type: string, x: number, y: number): void {
  el.dispatchEvent(new MouseEvent(type, {
    view: window, bubbles: true, cancelable: true, clientX: x, clientY: y,
  }));
}

function click(run: RoomRun, el: HTMLElement): void {
  const rect = el.getBoundingClientRect();
  for (const type of ['mouseenter', 'mouseover', 'mousemove', 'mousedown', 'mouseup', 'click']) {
    if (!run.current() || !el.isConnected || disabled(el)) return;
    mouse(el, type, rect.left + rect.width / 2, rect.top + rect.height / 2);
  }
}

async function applyToggle(run: RoomRun, panel: HTMLElement, target: Target): Promise<void> {
  // Re-read the current row after each delay. React may replace the switch
  // rather than updating its attributes in place.
  for (let i = 0; i <= 5 && run.current() && panel.isConnected; i++) {
    const toggle = findToggle(panel, target.label);
    if (!toggle) return;
    const state = readSwitch(toggle);
    if (state === target.desired) {
      target.done = true;
      return;
    }
    if (state === undefined || disabled(toggle)) return;
    if (i === 0) {
      if (target.clicks >= 2) return;
      target.clicks++;
      click(run, toggle);
    }
    if (i === 5 || !(await delay(100, run.signal))) return;
  }
}

function visiblePanel(player: HTMLElement, selector: string): HTMLElement | null {
  const panel = findControl(player, selector);
  if (!panel || panel.hidden || panel.getAttribute('aria-hidden') === 'true') return null;
  const style = getComputedStyle(panel);
  return style.display === 'none' || style.visibility === 'hidden' ? null : panel;
}

export async function applyPanel(
  run: RoomRun,
  selectors: typeof LIVE.gift | typeof LIVE.danmaku,
  targets: Target[],
): Promise<void> {
  const player = run.player;
  if (!player || !targets.length || !run.current()) return;

  // Reuse an open panel. Only send mouse-leave for a panel we opened.
  let panel = visiblePanel(player, selectors.panel);
  let button: HTMLElement | null = null;
  const rect = player.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  const move = (mx: number, my: number) => {
    mouse(document, 'mousemove', mx, my);
    mouse(player, 'mousemove', mx, my);
  };

  if (!panel) {
    move(x, y);
    if (!(await delay(300, run.signal)) || !run.current()) return;
    button = findControl(player, selectors.button);
    if (!button || disabled(button)) return;
    const buttonRect = button.getBoundingClientRect();
    const bx = buttonRect.left + buttonRect.width / 2;
    move(bx, rect.top + rect.height * 0.85);
    move(bx, buttonRect.top + buttonRect.height / 2);
    if (!(await delay(150, run.signal)) || !run.current() || !button.isConnected) return;
    if (!visiblePanel(player, selectors.panel)) click(run, button);
    for (let i = 0; i < 12 && run.current(); i++) {
      panel = visiblePanel(player, selectors.panel);
      if (panel || !(await delay(100, run.signal))) break;
    }
  }

  if (!panel) return;
  try {
    for (const target of targets) await applyToggle(run, panel, target);
  } finally {
    if (button && run.current() && button.isConnected) {
      if (panel.isConnected) mouse(panel, 'mouseleave', x, y);
      mouse(button, 'mouseout', x, y);
      mouse(button, 'mouseleave', x, y);
      move(x, y);
    }
  }
}
