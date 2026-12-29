import { PLAYER, SIDEBAR } from './selectors';

// Keep selectors local to the active player. Only an explicit aria-controls
// relationship can point to a menu mounted elsewhere in the document.
const CONTROLS = [
  'xg-controls', 'xg-definition', '.xgplayer-controls', '.xg-inner-controls',
  '.xgplayer-definition', '.douyin-player-controls-right', '.xg-right-grid',
  '[data-e2e*="quality"]', '[data-e2e*="resolution"]',
].join(',');
const MENU = [
  '[role="menu"]', '[role="listbox"]', '[role="menuitem"]', '[role="menuitemradio"]',
  '[role="option"]', '.xg-options-list', '.xgplayer-menu',
  '[class*="quality-menu" i]', '[class*="resolution-menu" i]', '[class*="definition-list" i]',
].join(',');
const BUTTON = 'button, [role="button"], [aria-controls], [aria-haspopup]';
const LABELS = `${BUTTON}, div, span, p, li, xg-icon, [role="menuitem"], [role="option"]`;
const UNAVAILABLE = 'a[href], [hidden], [inert], [disabled], [aria-hidden="true"], [aria-disabled="true"]';

const QUALITIES = new Map([
  ['智能', 0], ['自动', 0], ['画质', 0], ['清晰度', 0],
  ['流畅', 360], ['标清', 540], ['高清', 720], ['超清', 1080],
  ['2K', 1440], ['4K', 2160], ['8K', 4320], ['原画', Infinity],
]);

/** Match a whole label, never a caption which merely mentions a resolution. */
export function qualityRank(node: HTMLElement): number | undefined {
  const text = node.textContent?.replace(/\s+/g, '').toUpperCase() ?? '';
  const match = /^(?:流畅|标清|高清|超清|蓝光)?([248]K|\d{3,4}P)(?:\d{2,3}(?:帧|FPS))?$/.exec(text);
  if (!match) return QUALITIES.get(text);
  const resolution = match[1];
  return resolution.endsWith('P') ? parseInt(resolution, 10) : QUALITIES.get(resolution);
}

function available(node: HTMLElement): boolean {
  if (!node.isConnected || node.closest(UNAVAILABLE)) return false;
  const rect = node.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.bottom > 0
    && rect.left < window.innerWidth && rect.top < window.innerHeight
    && window.getComputedStyle(node).visibility !== 'hidden';
}

// A wrapper may contain just one item while the menu is being populated.
// Click the actual row, not the outer element with the same textContent.
function wrapsLabel(node: HTMLElement, rank: number): boolean {
  return Array.from(node.children).some((child) => child instanceof HTMLElement && qualityRank(child) === rank);
}

export function findQualityTrigger(root: HTMLElement): HTMLElement | null {
  let fallback: HTMLElement | null = null;
  for (const node of root.querySelectorAll<HTMLElement>(LABELS)) {
    const rank = qualityRank(node);
    if (rank === undefined || node.closest(MENU) || node.closest(SIDEBAR)) continue;
    const button = node.matches(BUTTON);
    if ((!button && wrapsLabel(node, rank)) || !available(node)) continue;
    if (node.closest(CONTROLS)) return node;
    // Generated class names can leave only a compact player label to hover.
    // A click still requires a separate menu or a list of quality choices.
    if (button || node.closest(PLAYER)) fallback ??= node;
  }
  return fallback;
}

// Some builds use only generated classes. Require a distinct group of
// resolution labels in the same controls before treating it as a menu.
function inQualityList(node: HTMLElement, trigger: HTMLElement): boolean {
  const controls = trigger.closest(CONTROLS) ?? trigger.closest(PLAYER);
  if (!controls?.contains(node)) return false;
  let row = node;
  while (row.parentElement && !row.parentElement.contains(trigger)) {
    const siblings = row.parentElement.children;
    for (const item of siblings) {
      if (item !== row && item instanceof HTMLElement && qualityRank(item) !== undefined) return true;
    }
    row = row.parentElement;
  }
  return false;
}

export function bestQualityOption(root: HTMLElement, trigger: HTMLElement) {
  const owner = trigger.closest('[aria-controls]');
  const id = owner && root.contains(owner) && owner.getAttribute('aria-controls');
  const linked = id ? document.getElementById(id) : null;
  let best: { node: HTMLElement; rank: number } | null = null;
  for (const node of (linked ?? root).querySelectorAll<HTMLElement>(LABELS)) {
    if (node.contains(trigger) || trigger.contains(node)) continue;
    const rank = qualityRank(node);
    if (!rank || rank <= (best?.rank ?? 0) || wrapsLabel(node, rank)) continue;
    if (!linked && (node.closest(SIDEBAR) || !(node.closest(MENU) || inQualityList(node, trigger)))) continue;
    if (!available(node)) continue;
    best = { node, rank };
  }
  return best;
}
